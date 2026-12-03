import { expect, test } from 'vitest';
import { applyCommand, sceneStartMs, validateForExport } from './index';
import { exampleProject } from './fixtures/projects';

test('chooses and clears a catalog cover without changing the project timeline or assets', () => {
  const initial = exampleProject();
  const assetId = 'dc424c2d-7711-4469-b92f-1335f3ef928b';
  expect(initial).not.toHaveProperty('coverAssetId');
  const covered = applyCommand(initial, { type: 'set-cover', assetId });
  expect(covered).toStrictEqual({ ...initial, coverAssetId: assetId });
  expect(applyCommand(covered, { type: 'set-cover', assetId: null })).toStrictEqual(initial);
  expect(initial).not.toHaveProperty('coverAssetId');
});

test('expands only the selected scene and its scene-end layers; global tracks keep absolute time', () => {
  const draft = exampleProject();
  const result = applyCommand(draft, { type: 'extend-scene', sceneId: 'intro', durationMs: 5000 });
  expect(sceneStartMs(result, 'outro')).toBe(5000);
  expect(result.durationMs).toBe(8000);
  expect(result.scenes[1]).toStrictEqual(draft.scenes[1]);
  expect(result.globalAudio).toStrictEqual(draft.globalAudio);
  expect(result.scenes[0]!.layers.map((l) => l.endMs)).toEqual([4200, 4200, 5000]);
  expect(draft).toStrictEqual(exampleProject());
});

test('replacing a take uses measured duration and matching local cues without a ripple', () => {
  const draft = exampleProject();
  const cues = [
    {
      id: 'fresh',
      text: 'Nueva',
      startMs: 10,
      endMs: 1000,
      words: [{ text: 'Nueva', startMs: 0, endMs: 990 }],
    },
  ];
  const result = applyCommand(draft, {
    type: 'replace-take',
    sceneId: 'intro',
    layerId: 'speech',
    assetId: 'new-voice',
    durationMs: 4800,
    spokenText: 'Hola',
    provider: 'upload',
    cues,
  });
  expect(result.assetIds).toContain('new-voice');
  expect(result.scenes[0]!.layers[0]).toMatchObject({
    id: 'speech',
    assetId: 'new-voice',
    endMs: 4800,
    take: { stale: false, durationMs: 4800 },
  });
  expect(result.scenes[0]!.layers[1]).toMatchObject({
    sourceAudioLayerId: 'speech',
    cues,
    endMs: 4200,
  });
  expect(sceneStartMs(result, 'outro')).toBe(4200);
  expect(result.scenes[1]).toStrictEqual(draft.scenes[1]);
  expect(result.globalAudio).toStrictEqual(draft.globalAudio);
  expect(validateForExport(result)).toContainEqual(
    expect.objectContaining({ code: 'layer-overflow', layerId: 'speech' })
  );
});

test('headline edits preserve voice metadata, narration edits mark its recorded text stale', () => {
  const draft = exampleProject();
  const head = applyCommand(draft, { type: 'set-headline', sceneId: 'intro', text: 'Nuevo' });
  expect(head.scenes[0]!.layers[0]).toStrictEqual(draft.scenes[0]!.layers[0]);
  expect(head.scenes[0]!.editorial).toEqual({ headline: 'Nuevo', narration: 'Hola' });
  const spoken = applyCommand(head, { type: 'set-narration', sceneId: 'intro', text: 'Mundo' });
  expect(spoken.scenes[0]!.layers[0]).toMatchObject({ take: { spokenText: 'Hola', stale: true } });
  expect(spoken.scenes[0]!.editorial?.headline).toBe('Nuevo');
});

test('moves, removes and inserts scenes by stable IDs while deriving the full duration', () => {
  const initial = exampleProject();
  const reordered = applyCommand(initial, {
    type: 'reorder-scene',
    sceneId: 'outro',
    beforeId: 'intro',
  });
  expect(reordered.scenes.map((s) => s.id)).toEqual(['outro', 'intro']);
  expect(sceneStartMs(reordered, 'intro')).toBe(3000);
  const cut = applyCommand(reordered, { type: 'remove-scene', sceneId: 'outro' });
  expect(cut.durationMs).toBe(7000);
  const restored = applyCommand(cut, { type: 'add-scene', scene: initial.scenes[1]! });
  expect(restored).toStrictEqual(initial);
  expect(() => applyCommand(initial, { type: 'remove-scene', sceneId: 'absent' })).toThrow();
});

test('edits layer position, props, ranges, cues and appearance without dropping explicit overrides', () => {
  let p = exampleProject();
  p = applyCommand(p, {
    type: 'update-layer',
    sceneId: 'intro',
    layerId: 'card',
    patch: { props: { headline: 'Otro' }, startMs: 100 },
  });
  p = applyCommand(p, { type: 'set-captions', sceneId: 'intro', layerId: 'captions', cues: [] });
  p = applyCommand(p, { type: 'set-style', ref: null });
  p = applyCommand(p, { type: 'set-brand', snapshot: null });
  expect(p.scenes[0]!.layers[2]).toMatchObject({
    startMs: 100,
    props: { headline: 'Otro' },
    overrides: { palette: ['azul'] },
  });
  expect(p.scenes[0]!.layers[1]).toMatchObject({ cues: [] });
  expect(p.styleRef).toBeNull();
  expect(p.brandSnapshot).toBeNull();
  const layer = p.scenes[0]!.layers[2]!;
  p = applyCommand(p, { type: 'remove-layer', sceneId: 'intro', layerId: 'card' });
  p = applyCommand(p, { type: 'add-layer', sceneId: 'intro', layer });
  p = applyCommand(p, {
    type: 'reorder-layer',
    sceneId: 'intro',
    layerId: 'card',
    beforeId: 'speech',
  });
  expect(p.scenes[0]!.layers.map((l) => l.id)).toEqual(['card', 'speech', 'captions']);
  expect(p.scenes[0]!.layers.map((l) => l.zIndex)).toEqual([0, 1, 2]);
  expect(() =>
    applyCommand(p, {
      type: 'update-layer',
      sceneId: 'intro',
      layerId: 'card',
      patch: { endMs: 10 },
    })
  ).toThrow();
});

test('global audio edits use absolute times and reject visual layers', () => {
  const initial = exampleProject();
  const result = applyCommand(initial, {
    type: 'update-layer',
    sceneId: null,
    layerId: 'music-track',
    patch: { endMs: 9000 },
  });
  expect(result.durationMs).toBe(9000);
  expect(result.scenes).toStrictEqual(initial.scenes);
  expect(() =>
    applyCommand(result, { type: 'add-layer', sceneId: null, layer: initial.scenes[1]!.layers[0]! })
  ).toThrow();
});

test('does not throw away measured words when the target has no caption layer', () => {
  const draft = exampleProject();
  draft.scenes[0]!.layers = draft.scenes[0]!.layers.filter((l) => l.type !== 'captions');
  expect(() =>
    applyCommand(draft, {
      type: 'replace-take',
      sceneId: 'intro',
      layerId: 'speech',
      assetId: 'fresh',
      durationMs: 1000,
      spokenText: 'Nueva',
      provider: 'upload',
      cues: [
        {
          id: 'c',
          text: 'Nueva',
          startMs: 0,
          endMs: 800,
          words: [{ text: 'Nueva', startMs: 20, endMs: 500 }],
        },
      ],
    })
  ).toThrow();
});

test.each(['keep', 'clear', 'replace'] as const)(
  'keeps linked caption edits when a take changes (%s cues)',
  (operation) => {
    const draft = exampleProject();
    const captions = draft.scenes[0]!.layers[1]!;
    if (captions.type !== 'captions') throw Error('fixture');
    captions.startMs = 300;
    captions.endAnchor = 'scene-end';
    const cues = [
      {
        id: 'fresh',
        text: 'Nueva',
        startMs: 100,
        endMs: 340,
        words: [{ text: 'Nueva', startMs: 0, endMs: 200 }],
      },
    ];
    const update = operation === 'keep' ? {} : { cues: operation === 'clear' ? [] : cues };
    const next = applyCommand(draft, {
      type: 'replace-take',
      sceneId: 'intro',
      layerId: 'speech',
      assetId: 'voice-2',
      provider: 'upload',
      durationMs: 4800,
      spokenText: 'Hola',
      ...update,
    });
    expect(next.scenes[0]!.layers[1]).toStrictEqual({ ...captions, ...update });
  }
);

test.each([5000, 6000, 6200])(
  'preserves a repairable anchored overflow when extending to %i ms',
  (durationMs) => {
    const draft = exampleProject();
    const layer = draft.scenes[0]!.layers[2]!;
    layer.startMs = 6000;
    layer.endMs = 6500;
    const partial = applyCommand(draft, { type: 'extend-scene', sceneId: 'intro', durationMs });
    expect(partial.scenes[0]!.layers[2]).toStrictEqual(layer);
    expect(validateForExport(partial)).toContainEqual(
      expect.objectContaining({ code: 'layer-overflow', layerId: 'card' })
    );
    const repaired = applyCommand(partial, {
      type: 'extend-scene',
      sceneId: 'intro',
      durationMs: 6600,
    });
    expect(repaired.scenes[0]!.layers[2]).toMatchObject({ startMs: 6000, endMs: 6600 });
    expect(validateForExport(repaired).map((d) => d.code)).not.toContain('layer-overflow');
  }
);

test.each([
  ['captions', 'captions'],
  ['captions', 'card'],
  ['card', null],
])('preserves z-indices for a no-op move of %s before %s', (layerId, beforeId) => {
  const draft = exampleProject();
  const layers = draft.scenes[0]!.layers;
  layers[1]!.zIndex = 10;
  layers[2]!.zIndex = -2;
  const reordered = applyCommand(draft, {
    type: 'reorder-layer',
    sceneId: 'intro',
    layerId: layerId!,
    beforeId,
  });
  expect(reordered.scenes[0]!.layers).toStrictEqual(layers);
});

test('keeps an editable anchor unchanged when requesting the current scene duration', () => {
  const draft = exampleProject();
  draft.scenes[0]!.layers[2]!.endMs = 3900;
  expect(
    applyCommand(draft, { type: 'extend-scene', sceneId: 'intro', durationMs: 4200 })
  ).toStrictEqual(draft);
});

test('renaming changes only the title and rejects a blank edit', () => {
  const original = exampleProject();
  expect(applyCommand(original, { type: 'set-title', title: 'Nuevo título' })).toStrictEqual({
    ...original,
    title: 'Nuevo título',
  });
  expect(() => applyCommand(original, { type: 'set-title', title: '   ' })).toThrow();
  expect(original.title).toBe('Dos escenas');
});

test('canvas changes retain stored geometry and reject zero dimensions', () => {
  const draft = exampleProject();
  const canvas = { width: 1920, height: 1080, fps: 24 };
  expect(applyCommand(draft, { type: 'set-canvas', canvas })).toStrictEqual({ ...draft, canvas });
  expect(() =>
    applyCommand(draft, { type: 'set-canvas', canvas: { ...canvas, width: 0 } })
  ).toThrow();
});

test('stacks an existing layer by its effective z-index and registers inserted media', () => {
  const draft = exampleProject();
  draft.scenes[0]!.layers[0]!.zIndex = 9;
  const moved = applyCommand(draft, {
    type: 'reorder-layer',
    sceneId: 'intro',
    layerId: 'speech',
    beforeId: 'card',
    order: 'z-index',
  });
  expect(moved.scenes[0]!.layers.map((l) => l.id)).toEqual(['captions', 'speech', 'card']);
  const layer = { ...draft.globalAudio[0]!, id: 'recording', assetId: 'new-audio' };
  const added = applyCommand(draft, { type: 'add-layer', sceneId: 'outro', layer });
  expect(added.assetIds).toEqual([...draft.assetIds, 'new-audio']);
});
test('moves an audio interval and all linked caption windows together, rejecting negative starts atomically', () => {
  const draft = exampleProject();
  const scene = draft.scenes[0]!;
  scene.layers[0]!.startMs = 500;
  scene.layers[1]!.startMs = 200;
  const moved = applyCommand(draft, {
    type: 'move-linked-audio',
    sceneId: 'intro',
    layerId: 'speech',
    startMs: 700,
  });
  expect(moved.scenes[0]!.layers.slice(0, 2)).toEqual(
    scene.layers.slice(0, 2).map((l) => ({ ...l, startMs: l.startMs + 200, endMs: l.endMs + 200 }))
  );
  expect(moved.scenes[0]!.layers.slice(2)).toEqual(scene.layers.slice(2));
  expect(moved.globalAudio).toEqual(draft.globalAudio);
  expect(() =>
    applyCommand(draft, {
      type: 'move-linked-audio',
      sceneId: 'intro',
      layerId: 'speech',
      startMs: 100,
    })
  ).toThrow(/antes/);
  expect(scene.layers[0]!.startMs).toBe(500);
});
test('changing a caption preset or audio association preserves cue IDs, times and words', () => {
  const source = exampleProject(),
    original = source.scenes[0]!.layers[1]!;
  const styled = applyCommand(source, {
    type: 'set-caption-preset',
    sceneId: 'intro',
    layerId: 'captions',
    ref: { id: 'minimal', version: 4 },
  });
  expect(styled.scenes[0]!.layers[1]).toEqual({
    ...original,
    templateRef: { id: 'minimal', version: 4 },
  });
  const unlinked = applyCommand(styled, {
    type: 'set-caption-source',
    sceneId: 'intro',
    layerId: 'captions',
    audioLayerId: null,
  });
  expect(unlinked.scenes[0]!.layers[1]).not.toHaveProperty('sourceAudioLayerId');
  expect(() =>
    applyCommand(unlinked, {
      type: 'set-caption-source',
      sceneId: 'intro',
      layerId: 'captions',
      audioLayerId: 'bye',
    })
  ).toThrow(/audio existente/);
  const linked = applyCommand(unlinked, {
    type: 'set-caption-source',
    sceneId: 'intro',
    layerId: 'captions',
    audioLayerId: 'speech',
  });
  expect(linked).toEqual(styled);
});

test('shortens a scene without retiming local layers or absolute tracks and names a blocking layer', () => {
  const draft = exampleProject();
  const command = { type: 'set-scene-duration' as const, sceneId: 'intro', durationMs: 3000 };
  expect(() => applyCommand(draft, command)).toThrow(/speech/);
  const scene = draft.scenes[0]!;
  scene.durationMs = 5000;
  draft.durationMs = 8000;
  scene.layers.forEach((layer) => {
    layer.startMs = 100;
    layer.endMs = 2900;
  });
  const shortened = applyCommand(draft, command);
  expect(shortened.scenes[0]).toEqual({ ...scene, durationMs: 3000 });
  expect(shortened.scenes[1]).toEqual(draft.scenes[1]);
  expect(sceneStartMs(shortened, 'outro')).toBe(3000);
  expect(shortened.globalAudio).toEqual(draft.globalAudio);
  expect(shortened.durationMs).toBe(7000);
  scene.layers = [];
  draft.globalAudio = [];
  expect(applyCommand(draft, command).durationMs).toBe(6000);
  expect(() => applyCommand(draft, { ...command, type: 'extend-scene' })).toThrow(/acortar/);
});
