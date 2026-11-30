import { execFileSync } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { bundle } from '@remotion/bundler';
import { assetPath } from '@workspace/render-contract/storage';
import { it, expect, vi } from 'vitest';
import { makeRenderQueue } from './render-queue';
import { bundlePublicPath } from './render-bundle-host';

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', ...args]);
function frame(file, seconds) {
  return ffmpeg(
    '-ss',
    String(seconds),
    '-i',
    file,
    '-frames:v',
    '1',
    '-vf',
    'scale=108:108',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    'pipe:1'
  );
}
function pixel(bytes, x, y) {
  const index = (y * 108 + x) * 3;
  return Array.from(bytes.subarray(index, index + 3));
}
function whitePixels(bytes) {
  let count = 0;
  for (let i = 0; i < bytes.length; i += 3)
    if (i >= 108 * 3 * 16 && Math.min(bytes[i], bytes[i + 1], bytes[i + 2]) > 150) count++;
  return count;
}

it.skipIf(import.meta.env.MODE !== 'legacy-media')(
  'renders a private ProRes original with sound, center crop, brand and timed subtitles',
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vw-legacy-media-'));
    const owner = randomUUID();
    vi.stubEnv('STUDIO_DATA_DIR', dir);
    vi.stubEnv('NODE_ENV', 'production');
    if (process.platform === 'darwin' && !process.env.REMOTION_BROWSER_EXECUTABLE)
      vi.stubEnv(
        'REMOTION_BROWSER_EXECUTABLE',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );
    const persist = async (file, mediaType) => {
      const bytes = await readFile(file),
        hash = createHash('sha256').update(bytes).digest('hex');
      await writeFile(await assetPath(dir, owner, hash, true), bytes);
      return { assetId: randomUUID(), hash, mediaType };
    };
    try {
      const source = join(dir, 'clip.mov'),
        logo = join(dir, 'logo.png');
      ffmpeg(
        '-f',
        'lavfi',
        '-i',
        "color=black:s=320x180:r=30,drawbox=x=0:y=0:w=40:h=180:color=red:t=fill,drawbox=x=70:y=0:w=180:h=180:color=blue:t=fill:enable='gte(t,1)'",
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=640',
        '-t',
        '1.4',
        '-c:v',
        'prores_ks',
        '-c:a',
        'pcm_s16le',
        source
      );
      ffmpeg('-f', 'lavfi', '-i', 'color=yellow:s=80x60', '-frames:v', '1', logo);
      const entry = await bundle({
        entryPoint: resolve('../../packages/remotion-compositions/src/entry.ts'),
        publicPath: bundlePublicPath,
        outDir: join(dir, 'bundle'),
      });
      const queue = makeRenderQueue({ serveUrl: entry, rendersDir: dir });
      const admission = {
        webJobId: randomUUID(),
        compositionId: 'VideoWithSubtitles',
        sourceAsset: {
          ...(await persist(source, 'video/quicktime')),
          durationMs: 1400,
          hasAudio: true,
        },
        logoAsset: await persist(logo, 'image/png'),
        inputProps: {
          durationInFrames: 42,
          aspectRatio: '1:1',
          template: 'minimal',
          language: 'es',
          backgroundColor: '#000000',
          brandKit: { logoPosition: 'top-right' },
          subtitles: [{ id: 1, start: 0, end: 0.9, text: 'Prueba visible' }],
        },
      };
      const id = queue.createJob({ ownerId: owner, admission });
      await vi.waitFor(
        () => expect(['completed', 'failed']).toContain(queue.jobs.get(id)?.status),
        { timeout: 90000, interval: 100 }
      );
      expect(queue.jobs.get(id)?.status).toBe('completed');
      const file = join(dir, id + '.mp4');
      const before = frame(file, 0),
        active = frame(file, 0.5),
        after = frame(file, 1.2);
      expect(Math.max(...pixel(before, 2, 48))).toBeLessThan(30); // the red source border was cropped
      expect(pixel(after, 54, 48)[2]).toBeGreaterThan(180); // a later frame of the original
      const [r, g, b] = pixel(before, 101, 4);
      expect(Math.min(r, g)).toBeGreaterThan(190);
      expect(b).toBeLessThan(40);
      expect(whitePixels(before)).toBe(0);
      expect(whitePixels(active)).toBeGreaterThan(8);
      expect(whitePixels(after)).toBe(0);
      const audio = ffmpeg(
        '-i',
        file,
        '-map',
        '0:a:0',
        '-ac',
        '1',
        '-ar',
        '8000',
        '-f',
        's16le',
        'pipe:1'
      );
      expect(audio.some((_, i) => i % 2 === 0 && Math.abs(audio.readInt16LE(i)) > 1000)).toBe(true);
      if (process.env.STUDIO_LEGACY_TEST_OUTPUT)
        await writeFile(process.env.STUDIO_LEGACY_TEST_OUTPUT, await readFile(file), {
          mode: 0o600,
          flag: 'wx',
        });
      const corrupt = join(dir, 'corrupt');
      await writeFile(corrupt, 'invalid media');
      const invalidId = queue.createJob({
        ownerId: owner,
        admission: {
          ...admission,
          webJobId: randomUUID(),
          sourceAsset: {
            ...(await persist(corrupt, 'video/mp4')),
            durationMs: 100,
            hasAudio: false,
          },
          inputProps: { ...admission.inputProps, durationInFrames: 3 },
        },
      });
      await vi.waitFor(() => expect(queue.jobs.get(invalidId)?.status).toBe('failed'), {
        timeout: 30000,
        interval: 100,
      });
      await expect(readFile(join(dir, invalidId + '.mp4'))).rejects.toMatchObject({
        code: 'ENOENT',
      });
    } finally {
      vi.unstubAllEnvs();
      await rm(dir, { recursive: true, force: true });
    }
  },
  120000
);
