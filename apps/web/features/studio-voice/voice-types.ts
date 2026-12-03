import { z } from 'zod';

export const MAX_SPEECH_CHARACTERS = 600;
export const voiceTones = {
  natural: { label: 'Natural', description: 'Ritmo conversacional y expresión equilibrada.' },
  calm: { label: 'Sereno', description: 'Una lectura más estable y contenida.' },
  expressive: { label: 'Expresivo', description: 'Más intención y variación entre frases.' },
} as const;
export type VoiceTone = keyof typeof voiceTones;

export const SpeechDraftSchema = z
  .object({
    requestId: z.uuid(),
    voiceId: z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/),
    text: z.string().trim().min(1).max(MAX_SPEECH_CHARACTERS),
    tone: z.enum(['natural', 'calm', 'expressive']),
    speed: z.number().min(0.7).max(1.2),
  })
  .strict();
export type SpeechDraft = z.infer<typeof SpeechDraftSchema>;

export interface StudioVoice {
  id: string;
  name: string;
  description: string;
  accent: string;
  previewUrl: string | null;
}
export interface VoicePage {
  voices: StudioVoice[];
  nextCursor: string | null;
}
export interface VoiceConnection {
  connected: boolean;
}
export interface VoiceClip {
  id: string;
  name: string;
  durationMs: number | null;
}
export type SpeechResult =
  | { state: 'ready'; asset: VoiceClip }
  | { state: 'pending' }
  | { state: 'failed'; message: string };
