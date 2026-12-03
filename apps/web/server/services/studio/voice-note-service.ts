import { randomUUID } from 'node:crypto';
import { serviceHeaders } from '@workspace/service-auth';
import { ValidationError } from '@/server/lib/utils';

const types = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/flac',
  'audio/x-m4a',
]);
export const MAX_VOICE_NOTE_BYTES = 16 * 1024 * 1024;

export async function transcribeVoiceNote(
  ownerId: string,
  body: ReadableStream<Uint8Array> | null,
  contentType: string | null,
  signal: AbortSignal
) {
  const mime = contentType?.split(';')[0]?.trim().toLowerCase();
  if (!mime || !types.has(mime) || !body)
    throw new ValidationError('Selecciona un archivo de audio compatible.');
  const reader = body.getReader();
  const chunks: ArrayBuffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_VOICE_NOTE_BYTES) {
        await reader.cancel();
        throw new ValidationError('La nota de voz debe ocupar como máximo 16 MB.');
      }
      chunks.push(Uint8Array.from(value).buffer);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) throw new ValidationError('La nota de voz está vacía.');
  const form = new FormData();
  form.append('file', new Blob(chunks, { type: mime }), 'nota');
  const origin = process.env.PYTHON_ENGINE_INTERNAL_URL || 'http://localhost:8000';
  const response = await fetch(origin + '/studio/transcribe-voice', {
    method: 'POST',
    headers: await serviceHeaders({
      ownerId,
      jobId: randomUUID(),
      audience: 'video-wizard-processing',
      scope: 'voice.transcribe',
    }),
    body: form,
    redirect: 'error',
    signal,
  }).catch(() => null);
  if (!response?.ok)
    throw new ValidationError(
      'Whisper local no está disponible. Conserva la grabación y vuelve a transcribirla.'
    );
  const result: { text?: unknown } = await response.json();
  if (typeof result.text !== 'string' || !result.text.trim())
    throw new ValidationError('Whisper no detectó voz en esta grabación.');
  return { text: result.text.trim() };
}
