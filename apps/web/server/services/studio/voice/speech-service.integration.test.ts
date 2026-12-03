import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { openStudioTestDb } from '@/test/studio-db';
import { studioVoiceConnections } from '@/server/db/schema';
import { AssetService } from '../asset-service';
import { ElevenLabsSpeech } from './elevenlabs';
import { openVoiceKey } from './voice-credential';
import { SpeechService } from './speech-service';

let database: Awaited<ReturnType<typeof openStudioTestDb>>;
let directory: string;
beforeAll(async () => {
  vi.stubEnv('BETTER_AUTH_SECRET', randomBytes(48).toString('hex'));
  database = await openStudioTestDb();
  directory = await mkdtemp(join(tmpdir(), 'studio-speech-'));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await database?.close();
  if (directory) await rm(directory, { recursive: true, force: true });
});
const key = 'fixture-owner-key';
const voicePage = () =>
  Response.json({ voices: [{ voice_id: 'v_1', name: 'Luz' }], has_more: false });

it('scopes encrypted credentials, preserves a working key on failed replacement, and disconnects', async () => {
  const owner = await database.createOwner(),
    other = await database.createOwner();
  const http = vi.fn<typeof fetch>(async (_url, init) =>
    new Headers(init?.headers).get('xi-api-key') === key
      ? voicePage()
      : Response.json({ detail: { status: 'invalid_api_key' } }, { status: 401 })
  );
  const service = new SpeechService(database.db, new ElevenLabsSpeech(http), directory);
  await expect(service.connection(other)).resolves.toEqual({ connected: false });
  await expect(service.connect(owner, { apiKey: key })).resolves.toEqual({ connected: true });
  const [row] = await database.db
    .select()
    .from(studioVoiceConnections)
    .where(eq(studioVoiceConnections.ownerId, owner));
  expect(row!.encryptedKey).not.toContain(key);
  expect(() => openVoiceKey(other, row!.encryptedKey)).toThrow();
  await expect(service.connect(owner, { apiKey: 'invalid' })).rejects.toMatchObject({
    status: 422,
  });
  await expect(service.voices(owner, null)).resolves.toMatchObject({ voices: [{ id: 'v_1' }] });
  await expect(service.voices(other, null)).rejects.toMatchObject({ status: 409 });
  expect(await service.disconnect(other)).toEqual({ connected: false });
  expect(await service.connection(owner)).toEqual({ connected: true });
  await service.disconnect(owner);
  await expect(service.voices(owner, null)).rejects.toMatchObject({ status: 409 });
});

it('admits each paid request once and atomically publishes a playable private asset', async () => {
  const owner = await database.createOwner(),
    other = await database.createOwner();
  const mp3 = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=340:duration=0.6',
    '-f',
    'mp3',
    '-codec:a',
    'libmp3lame',
    'pipe:1',
  ]);
  const started = Promise.withResolvers<void>(),
    finish = Promise.withResolvers<void>();
  let paid = 0;
  const http = vi.fn<typeof fetch>(async (_url, init) => {
    if (init?.method !== 'POST') return voicePage();
    paid++;
    started.resolve();
    await finish.promise;
    return new Response(new Uint8Array(mp3), { headers: { 'content-type': 'audio/mpeg' } });
  });
  const service = new SpeechService(database.db, new ElevenLabsSpeech(http), directory);
  const draft = {
    requestId: randomUUID(),
    text: 'Una toma / breve.',
    tone: 'calm',
    voiceId: 'v_1',
    speed: 0.95,
  };
  await service.connect(owner, { apiKey: key });
  const work = service.generate(owner, draft);
  await started.promise;
  try {
    expect(await service.generate(owner, draft)).toEqual({ state: 'pending' });
    await expect(service.generate(owner, { ...draft, speed: 1 })).rejects.toMatchObject({
      status: 409,
    });
  } finally {
    finish.resolve();
  }
  const ready = await work;
  if (ready.state !== 'ready')
    throw Error('The MP3 should have been ingested: ' + JSON.stringify(ready));
  expect(ready.asset.durationMs).toBeGreaterThan(550);
  expect(ready.asset.name).not.toContain('/');
  expect(await service.generate(owner, draft)).toEqual(ready);
  expect(paid).toBe(1);
  expect(await service.recent(other)).toEqual([]);
  await expect(
    new AssetService(database.db, directory).get(other, ready.asset.id)
  ).rejects.toThrow();
  await expect(service.generate(other, draft)).rejects.toMatchObject({ status: 409 });
  await service.disconnect(owner);
  expect(await service.recent(owner)).toEqual([ready.asset]);
  expect(await service.generate(owner, draft)).toEqual(ready);
});

it('validates short takes before sending text and retains the unsuccessful paid receipt', async () => {
  const owner = await database.createOwner();
  const http = vi.fn<typeof fetch>(async (_url, init) =>
    init?.method === 'POST'
      ? Response.json({ detail: { status: 'quota_exceeded', message: key } }, { status: 401 })
      : voicePage()
  );
  const service = new SpeechService(database.db, new ElevenLabsSpeech(http), directory);
  await service.connect(owner, { apiKey: key });
  const draft = {
    requestId: randomUUID(),
    text: 'Una toma.',
    tone: 'natural',
    voiceId: 'v_1',
    speed: 1,
  };
  for (const change of [
    { text: ' '.repeat(3) },
    { text: 'x'.repeat(601) },
    { speed: 1.21 },
    { tone: 'invalid' },
    { voiceId: 'v?x' },
  ])
    await expect(service.generate(owner, { ...draft, ...change })).rejects.toMatchObject({
      status: 400,
    });
  expect(http).toHaveBeenCalledTimes(1);
  const failed = await service.generate(owner, draft);
  expect(failed).toMatchObject({ state: 'failed', message: expect.stringMatching(/créditos/) });
  expect(JSON.stringify(failed)).not.toContain(key);
  expect(await service.generate(owner, draft)).toEqual(failed);
  expect(http).toHaveBeenCalledTimes(2);
  expect(await service.recent(owner)).toEqual([]);
});
