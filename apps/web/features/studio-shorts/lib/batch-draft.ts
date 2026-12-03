import {
  AssetDescriptorSchema,
  CaptionCueSchema,
  EngineIdSchema,
  ProjectRecordSchema,
} from '@workspace/video-project';
import { z } from 'zod';

const batchSchema = z.object({
  asset: AssetDescriptorSchema,
  cues: z.array(CaptionCueSchema),
  transcribed: z.boolean(),
  projects: z.array(ProjectRecordSchema),
});

export const rangeSettingsSchema = z.object({
  rows: z.array(z.object({ id: z.string(), start: z.string(), end: z.string() })),
  marksSeconds: z.object({ start: z.string(), end: z.string() }).optional(),
  engine: EngineIdSchema,
  ratio: z.enum(['9:16', '1:1', '4:5', '16:9']),
  fit: z.enum(['cover', 'contain']),
  template: z.string(),
});

const handoffSchema = z.object({
  assetId: z.uuid(),
  cues: z.array(CaptionCueSchema),
  ranges: z.array(z.object({ start: z.string(), end: z.string() })).min(1),
});

export type ShortsHandoff = z.infer<typeof handoffSchema>;

function read<T>(storage: Storage, key: string, schema: z.ZodType<T>) {
  try {
    return schema.safeParse(JSON.parse(storage.getItem(key) ?? 'null')).data;
  } catch {
    return undefined;
  }
}

export function batchKey(ownerId: string) {
  return 'studio:shorts:v1:' + ownerId;
}

export function writeDraft(storage: Storage, key: string, value: unknown) {
  try {
    if (value === undefined) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readBatch(ownerId: string) {
  const batch = read(localStorage, batchKey(ownerId), batchSchema);
  if (batch?.asset.ownerId === ownerId && batch.projects.every((p) => p.ownerId === ownerId))
    return batch;
}

export function readRangeSettings(key: string) {
  return read(localStorage, key, rangeSettingsSchema);
}

export function writeHandoff(ownerId: string, handoff: ShortsHandoff) {
  return writeDraft(sessionStorage, batchKey(ownerId), handoff);
}

export function readHandoff(ownerId: string) {
  return read(sessionStorage, batchKey(ownerId), handoffSchema);
}

export function clearHandoff(ownerId: string) {
  writeDraft(sessionStorage, batchKey(ownerId), undefined);
}
