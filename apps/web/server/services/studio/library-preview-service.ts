import {
  LibraryRefSchema,
  ProjectDraftSchema,
  TemplateOptionsSchema,
  TemplatePreviewDraftSchema,
  supportsStudioEngine,
  type EntryOf,
  type ProjectDraft,
} from '@workspace/video-project';
import { z } from 'zod';
import { ValidationError } from '@/server/lib/utils';
import type { LibraryService } from './library-service';
import type { TemplateService } from './template-service';
import { internal } from './remotion-service';
import { buildSnapshot } from './snapshot-service';

const instanceSchema = z.uuidv4();

export function componentPreview(entry: EntryOf<'component'>, id: string) {
  const manifest = entry.manifest;
  const custom = 'schemaVersion' in manifest ? manifest : undefined;
  const width = custom?.defaultSize.width ?? 640;
  const height = custom?.defaultSize.height ?? 360;
  const durationMs = Math.max(100, custom?.defaultDurationMs ?? 4000);
  const ref = { id: entry.id, version: entry.version };
  const timing = {
    id: 'sample-layer',
    startMs: 0,
    endMs: durationMs,
    endAnchor: 'scene-end',
    visible: true,
    zIndex: 0,
  };
  const layer = manifest.builtin
    ? {
        ...timing,
        type: 'captions',
        box: { x: 32, y: 200, width: 576, height: 120 },
        templateRef: ref,
        cues: [
          {
            id: 'intro',
            text: 'Vista previa',
            startMs: 0,
            endMs: 2000,
            words: [
              { text: 'Vista', startMs: 0, endMs: 800 },
              { text: 'previa', startMs: 800, endMs: 2000 },
            ],
          },
          {
            id: 'outro',
            text: 'de subtítulos',
            startMs: 2000,
            endMs: 4000,
            words: [
              { text: 'de', startMs: 0, endMs: 600 },
              { text: 'subtítulos', startMs: 600, endMs: 2000 },
            ],
          },
        ],
      }
    : {
        ...timing,
        type: 'component',
        box: { x: 0, y: 0, width, height },
        componentRef: ref,
        props: custom?.initialProps ?? {},
      };
  return ProjectDraftSchema.parse({
    schemaVersion: 1,
    id,
    title: entry.name,
    engine: entry.engine,
    canvas: { width, height, fps: 30 },
    durationMs,
    styleRef: null,
    brandSnapshot: null,
    assetIds: entry.assetIds,
    globalAudio: [],
    scenes: [{ id: 'sample-scene', durationMs, layers: [layer] }],
  });
}

export async function startLibraryPreview(
  ownerId: string,
  params: { kind: string; id: string; version: string },
  body: unknown,
  library: LibraryService,
  templates: TemplateService,
  signal: AbortSignal
) {
  const request = z
    .object({ instance: instanceSchema, template: TemplateOptionsSchema.optional() })
    .safeParse(body);
  const ref = LibraryRefSchema.safeParse({ id: params.id, version: Number(params.version) });
  if (!request.success || !ref.success || !['component', 'template'].includes(params.kind))
    throw new ValidationError('La solicitud de vista previa no es válida.');
  const { instance } = request.data;
  const entry = await library.get(ownerId, ref.data);
  if (
    (entry.kind !== 'component' && entry.kind !== 'template') ||
    entry.kind !== params.kind ||
    !supportsStudioEngine(entry, entry.engine) ||
    (entry.kind === 'component' && request.data.template)
  )
    throw new ValidationError('Esta versión no tiene una vista previa compatible.');
  const document =
    entry.kind === 'component'
      ? componentPreview(entry, instance)
      : await templates.preview(ownerId, entry, request.data.template);
  return renderLibraryPreview(ownerId, instance, document, signal);
}

export async function startTemplateDraftPreview(
  ownerId: string,
  body: unknown,
  templates: TemplateService,
  signal: AbortSignal
) {
  const request = z
    .object({ instance: instanceSchema, template: TemplatePreviewDraftSchema })
    .safeParse(body);
  if (!request.success) throw new ValidationError('La estructura de la vista previa no es válida.');
  const document = await templates.previewDraft(ownerId, request.data.template);
  return renderLibraryPreview(ownerId, request.data.instance, document, signal);
}

async function renderLibraryPreview(
  ownerId: string,
  instance: string,
  document: ProjectDraft,
  signal: AbortSignal
) {
  const snapshot = await buildSnapshot(
    ownerId,
    {
      ownerId,
      revision: instance,
      document: { ...document, id: instance },
      updatedAt: new Date().toISOString(),
    },
    signal
  );
  return internal(
    ownerId,
    { scope: 'preview.create', projectId: instance, previewId: instance },
    '/studio/previews',
    { compositionId: 'StudioProject', snapshot, instance },
    { signal }
  );
}

export function releaseLibraryPreview(ownerId: string, value: string | null) {
  const parsed = instanceSchema.safeParse(value);
  if (!parsed.success) throw new ValidationError('La instancia de vista previa no es válida.');
  const instance = parsed.data;
  return internal(
    ownerId,
    { scope: 'preview.release', projectId: instance, previewId: instance },
    '/studio/previews/' + instance,
    undefined,
    { release: true }
  );
}
