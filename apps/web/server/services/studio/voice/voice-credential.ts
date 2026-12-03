import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { requireEnv } from '@/server/lib/utils';
import { VoiceProblem } from './elevenlabs';

function accountKey(owner: string) {
  return Buffer.from(
    hkdfSync('sha256', requireEnv('BETTER_AUTH_SECRET'), owner, 'video-wizard/elevenlabs/v1', 32)
  );
}

export function sealVoiceKey(owner: string, key: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', accountKey(owner), iv);
  const ciphertext = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
  return [
    'v1',
    ...[iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')),
  ].join('.');
}

export function openVoiceKey(owner: string, envelope: string) {
  try {
    const [version, iv, tag, ciphertext] = envelope.split('.');
    if (version !== 'v1' || !iv || !tag || !ciphertext) throw new Error();
    const cipher = createDecipheriv(
      'aes-256-gcm',
      accountKey(owner),
      Buffer.from(iv, 'base64url'),
      { authTagLength: 16 }
    );
    cipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      cipher.update(Buffer.from(ciphertext, 'base64url')),
      cipher.final(),
    ]).toString('utf8');
  } catch {
    throw new VoiceProblem(409, 'Vuelve a conectar tu clave de ElevenLabs en Ajustes.');
  }
}
