import { z } from 'zod';
import {
  BrandSnapshotSchema,
  IdSchema,
  JsonObjectSchema,
  LibraryRefSchema,
  MillisecondsSchema,
} from './library';
import {
  BoxSchema,
  CanvasSchema,
  CaptionCueSchema,
  FocalPointSchema,
  LayerSchema,
  SceneSchema,
  parseProject,
} from './schema';
import type { Layer, ProjectDraft } from './schema';
import { projectDurationMs } from './time';

const scene = { sceneId: IdSchema };
const scope = { sceneId: IdSchema.nullable() };
const target = { ...scope, layerId: IdSchema };
const sibling = { beforeId: IdSchema.nullable().optional() };
const patch = z
  .strictObject({
    startMs: MillisecondsSchema,
    endMs: MillisecondsSchema,
    endAnchor: z.enum(['fixed', 'scene-end']),
    visible: z.boolean(),
    zIndex: z.int(),
    box: BoxSchema,
    overrides: JsonObjectSchema,
    props: JsonObjectSchema,
    assetId: IdSchema,
    sourceInMs: MillisecondsSchema,
    volume: z.number().nonnegative(),
    fit: z.enum(['cover', 'contain']),
    focalPoint: FocalPointSchema,
    text: z.string(),
    componentRef: LibraryRefSchema,
    templateRef: LibraryRefSchema,
    sourceAudioLayerId: IdSchema,
  })
  .partial();

export const ProjectCommandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('set-canvas'), canvas: CanvasSchema }),
  z.strictObject({ type: z.literal('set-title'), title: IdSchema }),
  z.strictObject({ type: z.literal('set-cover'), assetId: z.uuid().nullable() }),
  z.strictObject({ type: z.literal('add-scene'), scene: SceneSchema, ...sibling }),
  z.strictObject({ type: z.literal('remove-scene'), ...scene }),
  z.strictObject({ type: z.literal('reorder-scene'), ...scene, ...sibling }),
  z.strictObject({ type: z.literal('add-layer'), ...scope, layer: LayerSchema, ...sibling }),
  z.strictObject({ type: z.literal('remove-layer'), ...target }),
  z.strictObject({
    type: z.literal('reorder-layer'),
    ...target,
    ...sibling,
    order: z.literal('z-index').optional(),
  }),
  z.strictObject({ type: z.literal('update-layer'), ...target, patch }),
  z.strictObject({ type: z.literal('use-original-video'), ...scene, layerId: IdSchema }),
  z.strictObject({
    type: z.literal('set-captions'),
    ...scene,
    layerId: IdSchema,
    cues: z.array(CaptionCueSchema),
  }),
  z.strictObject({
    type: z.literal('set-caption-source'),
    ...scene,
    layerId: IdSchema,
    audioLayerId: IdSchema.nullable(),
  }),
  z.strictObject({
    type: z.literal('set-caption-preset'),
    ...scene,
    layerId: IdSchema,
    ref: LibraryRefSchema.nullable(),
  }),
  z.strictObject({
    type: z.literal('move-linked-audio'),
    ...scene,
    layerId: IdSchema,
    startMs: MillisecondsSchema,
  }),
  z.strictObject({
    type: z.literal('set-scene-template'),
    ...scene,
    ref: LibraryRefSchema.nullable(),
  }),
  z.strictObject({ type: z.literal('set-narration'), ...scene, text: z.string() }),
  z.strictObject({ type: z.literal('set-headline'), ...scene, text: z.string() }),
  z.strictObject({ type: z.literal('set-brand'), snapshot: BrandSnapshotSchema.nullable() }),
  z.strictObject({ type: z.literal('set-style'), ref: LibraryRefSchema.nullable() }),
  z.strictObject({
    type: z.literal('replace-take'),
    ...scene,
    layerId: IdSchema,
    assetId: IdSchema,
    durationMs: z.int().positive(),
    spokenText: z.string(),
    provider: IdSchema,
    cues: z.array(CaptionCueSchema).optional(),
  }),
  z.strictObject({ type: z.literal('extend-scene'), ...scene, durationMs: z.int().positive() }),
  z.strictObject({
    type: z.literal('set-scene-duration'),
    ...scene,
    durationMs: z.int().positive(),
  }),
]);
export type ProjectCommand = z.infer<typeof ProjectCommandSchema>;

function indexOfId<T extends { id: string }>(items: T[], id: string) {
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) throw new RangeError('No existe el elemento: ' + id);
  return index;
}
function get<T extends { id: string }>(items: T[], id: string) {
  return items[indexOfId(items, id)]!;
}
function insert<T extends { id: string }>(items: T[], item: T, beforeId?: string | null) {
  const index = beforeId == null ? items.length : indexOfId(items, beforeId);
  items.splice(index, 0, item);
}
function move<T extends { id: string }>(items: T[], id: string, beforeId?: string | null) {
  const index = indexOfId(items, id);
  if (id === beforeId || items[index + 1]?.id === (beforeId ?? undefined)) return false;
  const [item] = items.splice(index, 1);
  insert(items, item!, beforeId);
  return true;
}

export function isTakeStale(spokenText: string, narration?: string) {
  return !spokenText.trim() || (narration !== undefined && spokenText !== narration);
}

export function applyCommand(project: ProjectDraft, input: ProjectCommand): ProjectDraft {
  const command = ProjectCommandSchema.parse(input);
  // Zod returns an independent draft; failed edits never mutate the caller's revision.
  const draft = parseProject(project);
  const scenes = draft.scenes;
  function layersFor(sceneId: string | null): Layer[] {
    return sceneId === null ? draft.globalAudio : get(scenes, sceneId).layers;
  }
  switch (command.type) {
    case 'set-canvas':
      draft.canvas = command.canvas;
      break;
    case 'set-title':
      draft.title = command.title;
      break;
    case 'set-cover':
      if (command.assetId === null) delete draft.coverAssetId;
      else draft.coverAssetId = command.assetId;
      break;
    case 'add-scene':
      insert(scenes, command.scene, command.beforeId);
      break;
    case 'remove-scene':
      scenes.splice(indexOfId(scenes, command.sceneId), 1);
      break;
    case 'reorder-scene':
      move(scenes, command.sceneId, command.beforeId);
      break;
    case 'add-layer':
      insert(layersFor(command.sceneId), command.layer, command.beforeId);
      if ('assetId' in command.layer && !draft.assetIds.includes(command.layer.assetId))
        draft.assetIds.push(command.layer.assetId);
      if (
        command.layer.type === 'video' &&
        command.layer.playbackVariant &&
        !draft.assetIds.includes(command.layer.playbackVariant.assetId)
      )
        draft.assetIds.push(command.layer.playbackVariant.assetId);
      break;
    case 'remove-layer': {
      const layers = layersFor(command.sceneId);
      layers.splice(indexOfId(layers, command.layerId), 1);
      break;
    }
    case 'reorder-layer': {
      const layers = layersFor(command.sceneId);
      const ordered = command.order ? [...layers].sort((a, b) => a.zIndex - b.zIndex) : layers;
      if (!move(ordered, command.layerId, command.beforeId)) break;
      if (ordered !== layers) layers.splice(0, layers.length, ...ordered);
      layers.forEach((layer, i) => {
        layer.zIndex = i;
      });
      break;
    }
    case 'use-original-video': {
      const layer = get(get(scenes, command.sceneId).layers, command.layerId);
      if (layer.type !== 'video') throw new RangeError('Se requiere una capa de video.');
      const previous = layer.playbackVariant?.assetId;
      delete layer.playbackVariant;
      const layers = [...draft.globalAudio, ...scenes.flatMap((s) => s.layers)];
      if (
        previous &&
        !layers.some(
          (l) =>
            ('assetId' in l && l.assetId === previous) ||
            (l.type === 'video' && l.playbackVariant?.assetId === previous)
        )
      )
        draft.assetIds = draft.assetIds.filter((id) => id !== previous);
      break;
    }
    case 'update-layer': {
      const layer = get(layersFor(command.sceneId), command.layerId);
      Object.assign(layer, command.patch);
      break;
    }
    case 'set-captions': {
      const layer = get(layersFor(command.sceneId), command.layerId);
      if (layer.type !== 'captions') throw new RangeError('Se requiere una capa de subtítulos');
      layer.cues = command.cues;
      break;
    }
    case 'set-caption-source':
    case 'set-caption-preset': {
      const layers = layersFor(command.sceneId),
        layer = get(layers, command.layerId);
      if (layer.type !== 'captions') throw new RangeError('Se requiere una capa de subtítulos.');
      if (command.type === 'set-caption-preset') {
        if (command.ref) layer.templateRef = command.ref;
        else delete layer.templateRef;
      } else if (command.audioLayerId) {
        const source = [...layers, ...draft.globalAudio].find((l) => l.id === command.audioLayerId);
        if (source?.type !== 'audio')
          throw new RangeError('Selecciona una capa de audio existente.');
        layer.sourceAudioLayerId = command.audioLayerId;
      } else delete layer.sourceAudioLayerId;
      break;
    }
    case 'set-scene-template': {
      const target = get(scenes, command.sceneId);
      if (command.ref) target.templateRef = command.ref;
      else delete target.templateRef;
      break;
    }
    case 'set-headline':
    case 'set-narration': {
      const edited = get(scenes, command.sceneId);
      edited.editorial ??= {};
      if (command.type === 'set-headline') edited.editorial.headline = command.text;
      else {
        edited.editorial.narration = command.text;
        for (const layer of edited.layers) {
          if (layer.type === 'audio' && layer.take)
            layer.take.stale = isTakeStale(layer.take.spokenText, command.text);
        }
      }
      break;
    }
    case 'set-brand':
      draft.brandSnapshot = command.snapshot;
      break;
    case 'set-style':
      draft.styleRef = command.ref;
      break;
    case 'move-linked-audio': {
      const layers = get(scenes, command.sceneId).layers;
      const audio = get(layers, command.layerId);
      if (audio.type !== 'audio') throw new RangeError('Se requiere una capa de audio.');
      const delta = command.startMs - audio.startMs;
      for (const layer of layers) {
        if (
          layer !== audio &&
          !(layer.type === 'captions' && layer.sourceAudioLayerId === audio.id)
        )
          continue;
        if (layer.startMs + delta < 0)
          throw new RangeError('Una capa vinculada empezaría antes de la escena.');
        layer.startMs += delta;
        layer.endMs += delta;
      }
      break;
    }
    case 'replace-take': {
      const edited = get(scenes, command.sceneId);
      const layer = get(edited.layers, command.layerId);
      if (layer.type !== 'audio') throw new RangeError('Se requiere una capa de audio');
      layer.assetId = command.assetId;
      layer.sourceInMs = 0;
      layer.endMs = layer.startMs + command.durationMs;
      layer.endAnchor = 'fixed';
      layer.take = {
        durationMs: command.durationMs,
        provider: command.provider,
        spokenText: command.spokenText,
        stale: isTakeStale(command.spokenText, edited.editorial?.narration),
      };
      if (!draft.assetIds.includes(command.assetId)) draft.assetIds.push(command.assetId);
      if (command.cues === undefined) break;
      const linked = edited.layers.filter(
        (candidate): candidate is Extract<Layer, { type: 'captions' }> =>
          candidate.type === 'captions' && candidate.sourceAudioLayerId === layer.id
      );
      if (command.cues.length && !linked.length) {
        throw new RangeError(
          'Se requiere una capa vinculada para guardar los subtítulos de la toma'
        );
      }
      for (const captions of linked) {
        captions.cues = command.cues;
      }
      break;
    }
    case 'set-scene-duration':
    case 'extend-scene': {
      const edited = get(scenes, command.sceneId);
      if (command.durationMs < edited.durationMs) {
        if (command.type === 'extend-scene')
          throw new RangeError('La ampliación no puede acortar la escena');
        const blockers = edited.layers.flatMap((layer, index) =>
          layer.endMs > command.durationMs
            ? ['capa ' + (index + 1) + ' («' + layer.id + '», fin ' + layer.endMs + ' ms)']
            : []
        );
        if (blockers.length)
          throw new RangeError(
            'Ajusta el intervalo antes de acortar la escena: ' + blockers.join(', ') + '.'
          );
        edited.durationMs = command.durationMs;
        break;
      }
      if (command.durationMs === edited.durationMs) break;
      edited.durationMs = command.durationMs;
      for (const layer of edited.layers)
        if (layer.endAnchor === 'scene-end') layer.endMs = Math.max(layer.endMs, edited.durationMs);
      break;
    }
  }
  draft.durationMs = projectDurationMs(draft);
  return parseProject(draft);
}
