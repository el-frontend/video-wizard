import { randomUUID } from 'node:crypto';
import { validateForExport, type EntryOf } from '@workspace/video-project';
import { expect, it, vi } from 'vitest';
vi.mock('./remotion-service', () => ({ internal: vi.fn() }));

import { componentPreview } from './library-preview-service';

it.each(['remotion', 'hyperframes'] as const)('builds a timed caption sample for %s', (engine) => {
  const manifest: EntryOf<'component'>['manifest'] = {
    version: 1,
    props: {},
    builtin:
      engine === 'remotion'
        ? { kind: 'remotion-caption', preset: 'minimal' }
        : { kind: 'hyperframes-caption', preset: 'default' },
  };
  const entry: EntryOf<'component'> = {
    id: 'preset',
    name: 'Subtítulos',
    version: 2,
    kind: 'component',
    engine,
    manifest,
    assetIds: [],
  };
  const id = randomUUID();
  const draft = componentPreview(entry, id);
  expect(draft.id).toBe(id);
  expect(draft.engine).toBe(engine);
  expect(draft.scenes[0]?.layers[0]).toMatchObject({
    type: 'captions',
    templateRef: { id: 'preset', version: 2 },
    cues: [{ startMs: 0 }, { startMs: 2000 }],
  });
  expect(validateForExport(draft, { library: [entry] })).toEqual([]);
});
