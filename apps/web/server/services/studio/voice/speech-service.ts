import { createHash } from 'node:crypto';
import { and, desc, eq, isNotNull, max } from 'drizzle-orm';
import { z } from 'zod';
import type { db } from '@/server/db';
import { studioAssets, studioVoiceClips, studioVoiceConnections } from '@/server/db/schema';
import {
  MAX_SPEECH_CHARACTERS,
  SpeechDraftSchema,
  type SpeechResult,
} from '@/features/studio-voice/voice-types';
import { AssetService } from '../asset-service';
import { ElevenLabsSpeech, VoiceProblem } from './elevenlabs';
import { openVoiceKey, sealVoiceKey } from './voice-credential';

const connectionInput = z
  .object({
    apiKey: z
      .string()
      .trim()
      .min(1)
      .max(512)
      .regex(/^[!-~]+$/),
  })
  .strict();
const clipFields = {
  id: studioAssets.id,
  name: studioAssets.name,
  durationMs: studioAssets.durationMs,
};
const unresolved =
  'No se pudo confirmar esta toma. Revisa tus recursos y el historial de ElevenLabs antes de generar otra.';

export class SpeechService {
  private readonly assets: AssetService;
  constructor(
    private readonly database: typeof db,
    private readonly provider = new ElevenLabsSpeech(),
    dataDir?: string
  ) {
    this.assets = new AssetService(database, dataDir);
  }

  async connection(owner: string) {
    const [row] = await this.database
      .select({ owner: studioVoiceConnections.ownerId })
      .from(studioVoiceConnections)
      .where(eq(studioVoiceConnections.ownerId, owner));
    return { connected: Boolean(row) };
  }

  async connect(owner: string, input: unknown) {
    const parsed = connectionInput.safeParse(input);
    if (!parsed.success)
      throw new VoiceProblem(400, 'Introduce una clave de API válida de ElevenLabs.');
    const key = parsed.data.apiKey;
    // Verify a replacement before changing the current connection. Reading voices consumes no TTS credits.
    await this.provider.voices(key, undefined, 1);
    const encryptedKey = sealVoiceKey(owner, key);
    await this.database
      .insert(studioVoiceConnections)
      .values({ ownerId: owner, encryptedKey })
      .onConflictDoUpdate({ target: studioVoiceConnections.ownerId, set: { encryptedKey } });
    return { connected: true };
  }

  async disconnect(owner: string) {
    await this.database
      .delete(studioVoiceConnections)
      .where(eq(studioVoiceConnections.ownerId, owner));
    return { connected: false };
  }

  private async credential(owner: string) {
    const [row] = await this.database
      .select()
      .from(studioVoiceConnections)
      .where(eq(studioVoiceConnections.ownerId, owner));
    if (!row) throw new VoiceProblem(409, 'Conecta tu cuenta de ElevenLabs en Ajustes.');
    return openVoiceKey(owner, row.encryptedKey);
  }

  async voices(owner: string, cursor: string | null) {
    if (cursor && cursor.length > 2048)
      throw new VoiceProblem(400, 'La página de voces no es válida.');
    return this.provider.voices(await this.credential(owner), cursor ?? undefined);
  }

  recent(owner: string) {
    return this.database
      .select(clipFields)
      .from(studioVoiceClips)
      .innerJoin(
        studioAssets,
        and(
          eq(studioAssets.id, studioVoiceClips.assetId),
          eq(studioAssets.ownerId, studioVoiceClips.ownerId)
        )
      )
      .where(and(eq(studioVoiceClips.ownerId, owner), isNotNull(studioVoiceClips.assetId)))
      .groupBy(studioAssets.id)
      .orderBy(desc(max(studioVoiceClips.createdAt)))
      .limit(8);
  }

  private async replay(owner: string, id: string, hash: string): Promise<SpeechResult | null> {
    const [row] = await this.database
      .select()
      .from(studioVoiceClips)
      .where(and(eq(studioVoiceClips.ownerId, owner), eq(studioVoiceClips.requestId, id)));
    if (!row) return null;
    if (row.inputHash !== hash)
      throw new VoiceProblem(409, 'Esta solicitud corresponde a otra toma.');
    if (row.assetId) {
      const asset = await this.assets.get(owner, row.assetId);
      return {
        state: 'ready',
        asset: { id: asset.id, name: asset.name, durationMs: asset.durationMs ?? null },
      };
    }
    if (row.failure || Date.now() - row.createdAt.getTime() > 180_000)
      return { state: 'failed', message: row.failure || unresolved };
    return { state: 'pending' };
  }

  async generate(owner: string, input: unknown): Promise<SpeechResult> {
    const parsed = SpeechDraftSchema.safeParse(input);
    if (!parsed.success)
      throw new VoiceProblem(
        400,
        'Revisa la voz, el tono, la velocidad y el texto (máximo ' +
          MAX_SPEECH_CHARACTERS +
          ' caracteres).'
      );
    const { requestId, ...draft } = parsed.data;
    const hash = createHash('sha256').update(JSON.stringify(draft)).digest('hex');
    const previous = await this.replay(owner, requestId, hash);
    if (previous) return previous;
    const key = await this.credential(owner);
    const [claimed] = await this.database
      .insert(studioVoiceClips)
      .values({ ownerId: owner, requestId, inputHash: hash })
      .onConflictDoNothing()
      .returning({ id: studioVoiceClips.requestId });
    if (!claimed) {
      const existing = await this.replay(owner, requestId, hash);
      if (!existing) throw new VoiceProblem(409, 'No se pudo recuperar la solicitud de voz.');
      return existing;
    }
    const receipt = and(
      eq(studioVoiceClips.ownerId, owner),
      eq(studioVoiceClips.requestId, requestId)
    );
    try {
      const stream = await this.provider.synthesize(key, draft);
      const title = Array.from(
        draft.text
          .replace(/[^\p{L}\p{N}\p{M} -]+/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      )
        .slice(0, 52)
        .join('')
        .trim();
      const result = await this.assets.ingest(
        owner,
        {
          filename: 'Locución' + (title ? ' · ' + title : '') + '.mp3',
          mediaType: 'audio/mpeg',
          stream,
        },
        (register) =>
          this.database.transaction(async (tx) => {
            const asset = await register(tx);
            await tx.update(studioVoiceClips).set({ assetId: asset.id }).where(receipt);
            return asset;
          })
      );
      return {
        state: 'ready',
        asset: { id: result.id, name: result.name, durationMs: result.durationMs ?? null },
      };
    } catch (error) {
      const message =
        error instanceof VoiceProblem && error.status < 500 ? error.message : unresolved;
      await this.database.update(studioVoiceClips).set({ failure: message }).where(receipt);
      return { state: 'failed', message };
    }
  }
}
