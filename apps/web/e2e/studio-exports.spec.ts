import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { CaptionCue, CompanionRequest, ProjectRecord } from '@workspace/video-project';
import { action, api, test, expect } from './fixtures';

const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
function pcm(file: string) {
  const bytes = execFileSync('ffmpeg', [
    '-v',
    'error',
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
    'pipe:1',
  ]);
  return new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
}
function measureAudio(file: string, reference: string) {
  const mix = pcm(file),
    voice = pcm(reference);
  const rms = (a: number, b: number) =>
    Math.sqrt(mix.slice(a * 8, b * 8).reduce((v, s) => v + s * s, 0) / ((b - a) * 8));
  function align(startMs: number) {
    let best = { correlation: 0, offsetMs: 0 };
    for (let offset = 8 * 130; offset <= 8 * 270; offset++) {
      let dot = 0,
        a = 0,
        b = 0;
      for (let i = startMs * 8; i < (startMs + 340) * 8; i++) {
        dot += voice[i] * mix[i + offset];
        a += voice[i] ** 2;
        b += mix[i + offset] ** 2;
      }
      const correlation = dot / Math.sqrt(a * b);
      if (correlation > best.correlation) best = { correlation, offsetMs: offset / 8 };
    }
    return best;
  }
  const windows = [align(180), align(1820)];
  const silence = rms(0, 90),
    music = rms(4060, 4430);
  return { windows, initialRms: silence, musicTailRms: music };
}
for (const engine of ['remotion', 'hyperframes'] as const) {
  test(
    engine + ' publica clip, titular, dos cues, voz medida y música con offsets',
    async ({ studio: page }) => {
      test.setTimeout(185000);
      const fixture = resolve(process.env.STUDIO_QA_VOICE_DIR || '../../artifacts/studio-qa/voice');
      const bytes = await readFile(join(fixture, 'root-voice-elevenlabs.mp3'));
      expect(sha(bytes)).toBe('6d62dd8a1c46b3b587a79a4eb8a92bf034dc82ac82a4ad43ababcdaba75d3b9e');
      const observed = JSON.parse(
        await readFile(join(fixture, 'root-voice-audio.json'), 'utf8')
      ) as { spokenText: string; captions: CaptionCue[] };
      const canvas = { width: 640, height: 360, fps: 25 };
      const created = await api<ProjectRecord>(page, '/api/studio/projects', 'POST', {
        engine,
        canvas,
        title: 'Prueba audiovisual ' + engine,
      });
      const path = '/api/studio/projects/' + created.document.id;
      const clip = process.env.STUDIO_E2E_CLIP!,
        music = process.env.STUDIO_E2E_MUSIC!;
      expect(clip).toBeTruthy();
      expect(music).toBeTruthy();
      const timing = { startMs: 0, endMs: 4000, endAnchor: 'fixed', visible: true, zIndex: 0 };
      const titleBox = { x: 32, y: 16, width: 580, height: 96 };
      const p = await api<ProjectRecord>(page, path, 'PUT', {
        baseRevision: created.revision,
        document: {
          ...created.document,
          assetIds: [clip, music],
          durationMs: 4600,
          scenes: [
            {
              id: 'escena',
              durationMs: 4000,
              editorial: { narration: observed.spokenText },
              layers: [
                {
                  ...timing,
                  type: 'video',
                  id: 'clip',
                  assetId: clip,
                  sourceInMs: 400,
                  volume: 0,
                  fit: 'cover',
                  focalPoint: { x: 0.5, y: 0.5 },
                  box: { x: 0, y: 0, width: 640, height: 360 },
                },
                {
                  ...timing,
                  type: 'text',
                  id: 'titular',
                  zIndex: 1,
                  text: 'Prueba de estudio',
                  box: titleBox,
                },
                {
                  ...timing,
                  type: 'audio',
                  id: 'voz',
                  assetId: music,
                  startMs: 200,
                  endMs: 800,
                  sourceInMs: 0,
                  volume: 1,
                },
                {
                  ...timing,
                  type: 'captions',
                  id: 'subtitulos',
                  zIndex: 2,
                  sourceAudioLayerId: 'voz',
                  box: { x: 16, y: 232, width: 608, height: 118 },
                  cues: [],
                },
              ],
            },
            {
              id: 'cierre',
              durationMs: 600,
              layers: [
                { ...timing, type: 'text', id: 'fin', endMs: 600, text: 'Fin', box: titleBox },
              ],
            },
          ],
          globalAudio: [
            {
              ...timing,
              type: 'audio',
              id: 'musica',
              assetId: music,
              startMs: 600,
              endMs: 4520,
              sourceInMs: 320,
              volume: 0.28,
            },
          ],
        },
      });
      const pair = await api<{ token: string }>(page, path + '/pairing', 'POST', {});
      const bindingId = randomUUID();
      const binding = await action<{ token: string }>('/api/studio/companion/bind', pair.token, {
        bindingId,
        provider: 'codex',
      });
      const receipt = await api<CompanionRequest>(page, path + '/requests', 'POST', {
        provider: 'codex',
        bindingId,
        engine,
        baseRevision: p.revision,
        kind: 'voice',
        message: 'Reutilizar una toma medida',
        selection: { sceneId: 'escena', layerId: 'voz', captionId: null, timeMs: 200 },
        idempotencyKey: randomUUID(),
      });
      const grant = await action<{ token: string }>(
        path + '/bindings/' + bindingId + '/dispatch',
        binding.token,
        { action: 'claim', requestId: receipt.id }
      );
      const asset = await action<{ id: string; durationMs: number }>(
        '/api/studio/assets',
        grant.token,
        bytes,
        true
      );
      expect(asset.durationMs).toBe(3520);
      const record = await action<ProjectRecord>(path + '/audio', grant.token, {
        assetId: asset.id,
        baseRevision: p.revision,
        sceneId: 'escena',
        audioLayerId: 'voz',
        provider: 'upload',
        captionSource: 'transcription',
        captions: observed.captions,
        spokenText: observed.spokenText,
      });
      const done = await action<CompanionRequest>(
        path + '/requests/' + receipt.id + '/status',
        grant.token,
        { status: 'completed', resultRevision: record.revision }
      );
      expect(done.voice).toEqual({
        provider: 'upload',
        captionSource: 'transcription',
        durationMs: 3520,
      });
      expect((await api<CompanionRequest[]>(page, path + '/requests'))[0].resultRevision).toBe(
        record.revision
      );
      expect(
        record.document.scenes[0].layers
          .find((l) => l.type === 'captions')
          ?.cues.map((c) => [c.startMs, c.endMs])
      ).toEqual([
        [200, 1340],
        [1940, 3500],
      ]);
      await page.goto(process.env.STUDIO_E2E_URL + '/designer/' + p.document.id);
      await page.getByText('Exportaciones', { exact: true }).click();
      await page.getByRole('button', { name: 'Exportar revisión guardada' }).click();
      const folder = join(process.env.STUDIO_E2E_EVIDENCE!, engine);
      await mkdir(folder, { mode: 0o700 });
      await expect
        .poll(
          async () => {
            const [j] = await api<{ status: string; error?: string }[]>(page, path + '/exports');
            if (j?.status === 'failed') throw Error(j.error);
            return j?.status;
          },
          { timeout: 145000, intervals: [500, 1000, 1500] }
        )
        .toBe('completed');
      for (const [label, name] of [
        ['Descargar MP4', 'video.mp4'],
        ['Manifiesto', 'manifest.json'],
      ]) {
        const result = page.waitForEvent('download');
        await page.getByRole('link', { name: label, exact: true }).click();
        await (await result).saveAs(join(folder, name));
      }
      const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'));
      expect(manifest).toMatchObject({
        engine,
        revision: record.revision,
        projectId: p.document.id,
      });
      expect(JSON.stringify(manifest.dependencies)).toContain(sha(bytes));
      const file = join(folder, 'video.mp4');
      expect(sha(await readFile(file))).toBe(
        manifest.artifacts.find((a: { relativePath: string }) => a.relativePath === 'video.mp4')
          .sha256
      );
      const checker = resolve('../../scripts/verify-studio-media.ts');
      const result = JSON.parse(
        execFileSync(
          process.execPath,
          ['--import', 'tsx', checker, file, '4600', '640', '360', '25', 'audio'],
          { encoding: 'utf8' }
        )
      );
      expect(result.ok).toBe(true);
      const audio = measureAudio(file, join(fixture, 'root-voice-elevenlabs.mp3'));
      for (const ms of [0, 560, 2280, 3960, 4000, 4560]) {
        execFileSync('ffmpeg', [
          '-v',
          'error',
          '-i',
          file,
          '-ss',
          (ms / 1000).toString(),
          '-frames:v',
          '1',
          join(folder, 'frame-' + ms + '.png'),
        ]);
      }
      await writeFile(
        join(folder, 'medidas.json'),
        JSON.stringify({
          result,
          audio,
          voiceHash: sha(bytes),
          frames: [0, 560, 2280, 3960, 4000, 4560],
          receipt: { status: done.status, resultRevision: done.resultRevision },
        })
      );
      expect(audio.initialRms).toBeLessThan(12);
      expect(audio.musicTailRms).toBeGreaterThan(35);
      for (const sample of audio.windows) {
        expect(sample.correlation).toBeGreaterThan(0.7);
        expect(Math.abs(sample.offsetMs - 200)).toBeLessThanOrEqual(40);
      }
    }
  );
}
