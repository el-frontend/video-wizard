import { expect, it, vi } from 'vitest';
import { ElevenLabsSpeech } from './elevenlabs';

const key = 'test-key-used-only-in-fixtures';
it('lists the authenticated catalog using the provider cursor and a public preview', async () => {
  const http = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      voices: [
        {
          voice_id: 'voice_2',
          name: 'Luz',
          labels: { accent: 'mexicano', descriptive: 'warm' },
          preview_url: 'https://storage.googleapis.com/eleven-public-prod/luz.mp3',
        },
      ],
      has_more: true,
      next_page_token: 'second/page=',
    })
  );
  const api = new ElevenLabsSpeech(http);
  const page = await api.voices(key, 'first/page=');
  const [url, init] = http.mock.calls[0]!;
  expect(new URL(String(url)).searchParams.get('next_page_token')).toBe('first/page=');
  expect(String(url)).not.toContain(key);
  expect(new Headers(init?.headers).get('xi-api-key')).toBe(key);
  expect(page).toEqual({
    nextCursor: 'second/page=',
    voices: [
      {
        id: 'voice_2',
        name: 'Luz',
        accent: 'mexicano',
        description: 'warm',
        previewUrl: 'https://storage.googleapis.com/eleven-public-prod/luz.mp3',
      },
    ],
  });
});
it('sends per-take settings and fixes the output to MP3', async () => {
  const http = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response('mp3', { headers: { 'Content-Type': 'audio/mpeg' } }));
  const api = new ElevenLabsSpeech(http);
  for await (const chunk of await api.synthesize(key, {
    voiceId: 'v_1',
    text: 'Hola',
    tone: 'expressive',
    speed: 1.1,
  }))
    expect(chunk.length).toBeGreaterThan(0);
  const [url, init] = http.mock.calls[0]!;
  expect(String(url)).toBe(
    'https://api.elevenlabs.io/v1/text-to-speech/v_1?output_format=mp3_44100_128'
  );
  expect(JSON.parse(String(init?.body))).toMatchObject({
    text: 'Hola',
    model_id: 'eleven_multilingual_v2',
    voice_settings: { speed: 1.1, style: expect.any(Number), stability: expect.any(Number) },
  });
  expect(init?.redirect).toBe('error');
});
it('returns an actionable error without echoing provider data or expiring the Studio session', async () => {
  const api = new ElevenLabsSpeech(
    vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          detail: { status: 'quota_exceeded', message: key },
        },
        { status: 401 }
      )
    )
  );
  await expect(api.voices(key)).rejects.toMatchObject({
    status: 422,
    message: expect.stringMatching(/créditos/i),
  });
});
