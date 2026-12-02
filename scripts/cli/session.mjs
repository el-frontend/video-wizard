import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { digest, sessionCookiePattern } from './studio-client.mjs';

function sessionPath(origin) {
  const configRoot = process.env.XDG_CONFIG_HOME;
  const directory = join(
    configRoot && isAbsolute(configRoot) ? configRoot : join(homedir(), '.config'),
    'video-wizard'
  );
  return { directory, file: join(directory, 'session-' + digest(origin) + '.json') };
}

function privateMode(info) {
  return (info.mode & 0o077) === 0 && (!process.getuid || info.uid === process.getuid());
}

export async function readSession(origin) {
  const { directory, file } = sessionPath(origin);
  try {
    const info = await lstat(directory);
    if (!info.isDirectory() || !privateMode(info))
      throw Error('CLI session directory must be private.');
    const handle = await open(
      file,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
    );
    try {
      const entry = await handle.stat();
      if (!entry.isFile() || !privateMode(entry) || entry.size > 4096) {
        throw Error('CLI session file must be private.');
      }
      const saved = JSON.parse(await handle.readFile('utf8'));
      if (saved?.origin !== origin || !sessionCookiePattern.test(saved?.cookie)) {
        throw Error('CLI session file is invalid. Run pnpm clip login again.');
      }
      return saved.cookie;
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export async function saveSession(origin, cookie) {
  const { directory, file } = sessionPath(origin);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const info = await lstat(directory);
  if (!info.isDirectory() || !privateMode(info))
    throw Error('CLI session directory must be private.');
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, JSON.stringify({ origin, cookie }), { flag: 'wx', mode: 0o600 });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}
