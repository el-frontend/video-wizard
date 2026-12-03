import { z } from 'zod';
import type { SpeechDraft, VoicePage, VoiceTone } from '@/features/studio-voice/voice-types';

const api = 'https://api.elevenlabs.io';
const tones = {
  natural: { stability: 0.5, style: 0 },
  calm: { stability: 0.82, style: 0 },
  expressive: { stability: 0.34, style: 0.45 },
} satisfies Record<VoiceTone, { stability: number; style: number }>;
const catalog = z.object({
  voices: z.array(
    z.object({
      voice_id: z.string(),
      name: z.string(),
      description: z.string().nullish(),
      labels: z.record(z.string(), z.unknown()).nullish(),
      preview_url: z.string().nullish(),
    })
  ),
  has_more: z.boolean(),
  next_page_token: z.string().nullish(),
});

export class VoiceProblem extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

function publicPreview(value: string | null | undefined) {
  if (!value || !URL.canParse(value)) return null;
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  return u.hostname === 'storage.googleapis.com' || u.hostname.endsWith('.elevenlabs.io')
    ? u.href
    : null;
}

async function providerFailure(response: Response) {
  const body = await response.json().catch(() => null);
  const code = body?.detail?.status;
  if (code === 'quota_exceeded' || code === 'insufficient_credits' || response.status === 402)
    return new VoiceProblem(
      422,
      'Tu cuenta de ElevenLabs tiene créditos insuficientes para esta operación.'
    );
  if (code === 'missing_permissions' || response.status === 403)
    return new VoiceProblem(
      422,
      'Revisa los permisos de la clave en ElevenLabs: acceso de lectura a voces y de uso a texto a voz.'
    );
  if (response.status === 401)
    return new VoiceProblem(422, 'ElevenLabs rechazó la clave. Revísala en Ajustes.');
  if (response.status === 429)
    return new VoiceProblem(
      429,
      'ElevenLabs está recibiendo muchas solicitudes. Espera un momento y vuelve a intentarlo.'
    );
  if (response.status === 404 || code === 'voice_not_found')
    return new VoiceProblem(422, 'Esa voz ya no está disponible. Actualiza la lista y elige otra.');
  if (response.status === 400 || response.status === 422)
    return new VoiceProblem(422, 'ElevenLabs no pudo procesar la solicitud con esos datos.');
  return new VoiceProblem(502, 'ElevenLabs no pudo completar la operación.');
}

export class ElevenLabsSpeech {
  constructor(private readonly http: typeof fetch = fetch) {}

  private async request(path: string, key: string, init: RequestInit) {
    const response = await this.http(api + path, {
      ...init,
      headers: { ...init.headers, 'xi-api-key': key },
      cache: 'no-store',
      redirect: 'error',
    }).catch(() => {
      throw new VoiceProblem(503, 'No se pudo contactar con ElevenLabs.');
    });
    if (!response.ok) throw await providerFailure(response);
    return response;
  }

  async voices(key: string, cursor?: string, limit = 50): Promise<VoicePage> {
    const query = new URLSearchParams({ page_size: String(limit), include_total_count: 'false' });
    if (cursor) query.set('next_page_token', cursor);
    const response = await this.request('/v2/voices?' + query, key, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    const parsed = catalog.safeParse(await response.json().catch(() => null));
    if (!parsed.success || (parsed.data.has_more && !parsed.data.next_page_token))
      throw new VoiceProblem(502, 'ElevenLabs devolvió un catálogo de voces ilegible.');
    return {
      voices: parsed.data.voices.map((v) => ({
        id: v.voice_id,
        name: v.name,
        previewUrl: publicPreview(v.preview_url),
        accent: typeof v.labels?.accent === 'string' ? v.labels.accent : '',
        description:
          v.description || (typeof v.labels?.descriptive === 'string' ? v.labels.descriptive : ''),
      })),
      nextCursor: parsed.data.has_more ? parsed.data.next_page_token! : null,
    };
  }

  async synthesize(key: string, draft: Omit<SpeechDraft, 'requestId'>) {
    const response = await this.request(
      '/v1/text-to-speech/' + encodeURIComponent(draft.voiceId) + '?output_format=mp3_44100_128',
      key,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({
          text: draft.text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            ...tones[draft.tone],
            speed: draft.speed,
            similarity_boost: 0.75,
            use_speaker_boost: true,
          },
        }),
        signal: AbortSignal.timeout(90_000),
      }
    );
    if (
      !response.body ||
      !/^(audio\/mpeg|application\/octet-stream)(;|$)/i.test(
        response.headers.get('Content-Type') ?? ''
      )
    )
      throw new VoiceProblem(502, 'ElevenLabs devolvió una respuesta sin audio MP3.');
    return readAudio(response.body);
  }
}

async function* readAudio(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 8 * 1024 * 1024)
        throw new VoiceProblem(502, 'El audio supera el tamaño de una toma corta.');
      yield value;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
