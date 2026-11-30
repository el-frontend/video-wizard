import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { openStudioTestDb } from '@/test/studio-db';
import { AssetService } from './asset-service';
import { LibraryService } from './library-service';
import { ProjectService } from './project-service';
import { validateSnapshot } from '@workspace/render-contract';
import { snapshotBuilder } from './snapshot-service';
import { TemplateService } from './template-service';

it('reopens audio slot instances with take provenance only for the original recording', async () => {
  const fixture = await openStudioTestDb();
  const dir = await mkdtemp(join(tmpdir(), 'studio-template-audio-'));
  try {
    vi.stubEnv('STUDIO_DATA_DIR', dir);
    vi.doMock('@/server/db', () => ({ db: fixture.db }));
    const owner = await fixture.createOwner();
    const assets = new AssetService(fixture.db, dir);
    const projects = new ProjectService(fixture.db);
    const library = new LibraryService(fixture.db, dir);
    const templates = new TemplateService(library, projects, assets);
    async function recording(seconds: number) {
      const filename = seconds + 's.wav',
        path = join(dir, filename);
      execFileSync(
        'ffmpeg',
        [
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=220:duration=' + seconds,
          '-ar',
          '16000',
          path,
        ],
        { timeout: 15000 }
      );
      return assets.ingest(owner, {
        filename,
        mediaType: 'audio/wav',
        stream: createReadStream(path),
      });
    }
    const original = await recording(4),
      replacement = await recording(2);
    expect(original.durationMs).toBe(4000);
    expect(replacement.durationMs).toBe(2000);
    const take = {
      durationMs: original.durationMs!,
      provider: 'archivo',
      spokenText: 'Texto de ensayo',
      stale: false,
    };
    const timing = { startMs: 230, endMs: 3200, sourceInMs: 175, endAnchor: 'fixed' as const };
    const template = await templates.publish(owner, {
      kind: 'template',
      id: 'prueba-de-toma',
      version: 1,
      name: 'Toma y duración',
      assetIds: [original.id],
      engine: 'remotion',
      manifest: { version: 1, props: { voz: { type: 'string' } } },
      structure: {
        version: 1,
        canvas: { width: 640, height: 360, fps: 25 },
        styleRef: null,
        globalAudio: [],
        scenes: [
          {
            id: 'escena',
            durationMs: 4000,
            editorial: { narration: take.spokenText },
            layers: [
              {
                type: 'audio',
                id: 'toma',
                assetId: original.id,
                ...timing,
                zIndex: 0,
                visible: true,
                volume: 1,
                take,
              },
            ],
          },
        ],
        slots: { voz: { field: 'asset', sceneId: 'escena', layerId: 'toma' } },
      },
    });
    async function reopen(content: Record<string, string>) {
      const record = await templates.instantiate(owner, {
        templateRef: { id: template.id, version: template.version },
        engine: 'remotion',
        content,
      });
      const reopened = await projects.get(owner, record.document.id);
      const { document } = reopened;
      const diagnostics = validateSnapshot(await snapshotBuilder(assets, library)(owner, reopened));
      expect(diagnostics.filter((item) => item.severity === 'error')).toEqual(
        content.voz === replacement.id
          ? [
              expect.objectContaining({
                code: 'source-end-range',
                sceneId: document.scenes[0]!.id,
                layerId: document.scenes[0]!.layers[0]!.id,
              }),
            ]
          : []
      );
      expect(document.scenes[0]!.durationMs).toBe(4000);
      return reopened;
    }
    const instance = await reopen({ voz: replacement.id });
    const changed = instance.document.scenes[0]!.layers.find((layer) => layer.type === 'audio')!;
    expect(changed).toMatchObject({ ...timing, assetId: replacement.id });
    expect(changed.take).toBeUndefined();
    expect((await reopen({})).document.scenes[0]!.layers[0]).toMatchObject({
      ...timing,
      assetId: original.id,
      take,
    });
    expect((await reopen({ voz: original.id })).document.scenes[0]!.layers[0]).toMatchObject({
      ...timing,
      assetId: original.id,
      take,
    });

    const remote = await projects.save(owner, instance.document.id, {
      baseRevision: instance.revision,
      document: { ...instance.document, title: 'Edición remota' },
    });
    const local = {
      baseRevision: instance.revision,
      document: { ...instance.document, title: 'Edición local' },
    };
    await expect(projects.save(owner, instance.document.id, local)).rejects.toMatchObject({
      current: remote,
    });
    const copy = await projects.copyDraft(owner, instance.document.id, local);
    const rescued = await projects.get(owner, copy.document.id);
    expect(copy.document.id).not.toBe(instance.document.id);
    expect(rescued.document).toEqual({ ...local.document, id: copy.document.id });
    expect((await projects.get(owner, instance.document.id)).revision).toBe(remote.revision);
    const { exportsService } = await import('./export-service');
    await expect(
      exportsService.enqueue(owner, rescued.document.id, {
        baseRevision: rescued.revision,
        idempotencyKey: randomUUID(),
      })
    ).rejects.toThrow(
      'El tramo de la capa «' + changed.id + '» supera la duración medida del recurso.'
    );
  } finally {
    vi.doUnmock('@/server/db');
    vi.unstubAllEnvs();
    await fixture.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);
