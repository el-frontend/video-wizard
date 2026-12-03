import { z } from 'zod';

export const CreativeMessageSchema = z.strictObject({
  id: z.uuid(),
  message: z.string().trim().min(1).max(6000),
});

export type CreativeTurnStatus = 'draft' | 'queued' | 'pending' | 'completed' | 'failed';
export type CreativeArtifact = { kind: 'asset' | 'proposal'; id: string };
export interface CreativeTurn {
  id: string;
  requestId?: string;
  source: 'studio' | 'codex' | 'claude';
  prompt: string | null;
  reply: string | null;
  status: CreativeTurnStatus;
  artifacts: CreativeArtifact[];
}
