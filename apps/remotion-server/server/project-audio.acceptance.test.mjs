import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { it, expect, vi } from 'vitest';
import { assetPath } from '@workspace/render-contract/storage';
import { exampleProject } from '@workspace/video-project/fixtures';
import { RemotionProjectAdapter } from './project-adapter';

function firstTone(file) {
  const pcm = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    file,
    '-map',
    '0:a:0',
    '-ac',
    '1',
    '-ar',
    '48000',
    '-f',
    's16le',
    'pipe:1',
  ]);
  for (let i = 0; i < pcm.length; i += 2) if (Math.abs(pcm.readInt16LE(i)) > 1000) return i / 2;
  throw Error('Falta el tono de prueba.');
}

it.skipIf(import.meta.env.MODE !== 'project-audio').each([
  [24, 32000, 125, true],
  [30, 44100, 100, true],
  [25, 48000, 200, false],
])(
  'preserves decoded onset and track selection at %i fps, %i Hz, %i ms, audible=%s',
  async (fps, rate, startMs, audible) => {
    const dir = await mkdtemp(join(tmpdir(), 'studio-mux-'));
    vi.stubEnv('NODE_ENV', 'production');
    if (process.platform === 'darwin' && !process.env.REMOTION_BROWSER_EXECUTABLE)
      vi.stubEnv(
        'REMOTION_BROWSER_EXECUTABLE',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );
    try {
      const ownerId = randomUUID(),
        file = join(dir, 'tone.wav'),
        workspace = join(dir, 'attempt');
      await mkdir(workspace);
      execFileSync('ffmpeg', [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=800:sample_rate=' + rate + ':duration=0.3',
        '-af',
        'adelay=250',
        '-c:a',
        'pcm_s16le',
        file,
      ]);
      const bytes = await readFile(file),
        hash = createHash('sha256').update(bytes).digest('hex');
      await writeFile(await assetPath(dir, ownerId, hash, true), bytes);
      const document = {
        ...exampleProject(),
        canvas: { width: 160, height: 160, fps },
        durationMs: 1000,
        styleRef: null,
        brandSnapshot: null,
        assetIds: ['tone'],
        scenes: [{ id: 'intro', durationMs: 1000, layers: [] }],
        globalAudio: [
          {
            id: 'track',
            type: 'audio',
            assetId: 'tone',
            startMs,
            endMs: startMs + 500,
            endAnchor: 'fixed',
            visible: true,
            zIndex: 0,
            sourceInMs: 0,
            volume: audible ? 1 : 0,
          },
        ],
      };
      const snapshot = {
        ownerId,
        revision: randomUUID(),
        document,
        bundles: {},
        diagnostics: [],
        dependencies: {
          libraries: {},
          assets: {
            tone: {
              id: 'tone',
              name: 'tono',
              hash,
              mediaType: 'audio/wav',
              url: 'media/' + hash,
              durationMs: 550,
              hasAudio: true,
            },
          },
        },
      };
      const adapter = new RemotionProjectAdapter(dir);
      const prepared = await adapter.prepare(snapshot, workspace);
      const result = await adapter.render(prepared, {
        signal: new AbortController().signal,
        onProgress: () => {},
      });
      expect(result.hasAudio).toBe(audible);
      expect(Math.abs(result.durationMs - 1000)).toBeLessThan(1000 / fps);
      if (audible) {
        const offsetSamples = firstTone(join(workspace, 'video.mp4')) - firstTone(file);
        expect(Math.abs(offsetSamples - startMs * 48)).toBeLessThan(48);
      }
    } finally {
      vi.unstubAllEnvs();
      await rm(dir, { recursive: true, force: true });
    }
  },
  90000
);
