import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const videoTypes = new Map([
  ['.mp4', 'video/mp4'],
  ['.mov', 'video/quicktime'],
  ['.m4v', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.mkv', 'video/x-matroska'],
]);

export const sessionCookiePattern = /^(?:__Secure-)?better-auth\.session_token=[^;\s,]+$/;

export const digest = (value) => createHash('sha256').update(value).digest('hex');

export class StudioHttpError extends Error {
  constructor(method, path, status, detail) {
    super(`Studio ${method} ${path} returned HTTP ${status}.${detail ? ' ' + detail : ''}`);
    this.status = status;
  }
}

export function studioDetail(value) {
  return typeof value === 'string'
    ? value
        .slice(0, 1000)
        .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
        .trim()
    : '';
}

export function studioClient(origin, cookie, commandSignal) {
  const url = new URL(origin);
  const local =
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.hostname.endsWith('.localhost');
  if (
    url.origin !== origin ||
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
  ) {
    throw Error('Studio origin must be a canonical HTTPS origin or local HTTP origin.');
  }

  function send(
    path,
    options = {},
    sessionCookie = cookie,
    signal = AbortSignal.timeout(15 * 60 * 1000)
  ) {
    const signals = [signal, commandSignal].filter(Boolean);
    return fetch(origin + path, {
      ...options,
      headers: {
        Origin: origin,
        ...(sessionCookie && { Cookie: sessionCookie }),
        ...options.headers,
      },
      redirect: 'error',
      signal: AbortSignal.any(signals),
    });
  }

  async function request(path, options, sessionCookie, signal) {
    const response = await send(path, options, sessionCookie, signal);
    if (!response.ok) {
      let detail;
      if (
        path.startsWith('/api/studio/') &&
        response.headers.get('content-type')?.includes('application/json')
      ) {
        const error = await response.json().catch(() => null);
        detail = studioDetail(error?.error);
      } else {
        await response.body?.cancel();
      }
      throw new StudioHttpError(options?.method ?? 'GET', path, response.status, detail);
    }
    return response;
  }

  function post(body) {
    return {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    };
  }

  async function data(path, options, signal) {
    const result = await (await request(path, options, undefined, signal)).json();
    if (result?.success !== true) throw Error('Studio returned an unexpected response for ' + path);
    return result.data;
  }

  return {
    async login(showUrl) {
      const clientId = 'video-wizard-cli';
      const response = await request('/api/auth/device/code', post({ client_id: clientId }), null);
      const {
        user_code: userCode,
        device_code: deviceCode,
        expires_in: expires,
        interval,
      } = await response.json();
      if (
        typeof userCode !== 'string' ||
        !/^[A-Z0-9]{4}-?[A-Z0-9]{4}$/.test(userCode) ||
        typeof deviceCode !== 'string' ||
        !deviceCode ||
        !Number.isSafeInteger(interval) ||
        interval < 1 ||
        !Number.isSafeInteger(expires) ||
        expires < 1 ||
        expires > 600
      ) {
        throw Error('Studio returned an invalid device authorization request.');
      }
      const url = new URL('/cli/authorize', origin);
      url.searchParams.set('user_code', userCode);
      showUrl(url.href, userCode);
      const deadline = Date.now() + expires * 1000;
      let delay = interval * 1000;
      const exchange = post({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: deviceCode,
        client_id: clientId,
      });
      while (Date.now() + delay < deadline) {
        await sleep(delay, undefined, { signal: commandSignal });
        const remaining = deadline - Date.now();
        if (remaining <= 0) break;
        const result = await send(
          '/api/auth/device/token',
          exchange,
          null,
          AbortSignal.timeout(remaining)
        );
        if (result.ok) {
          const signedCookie = result.headers
            .getSetCookie()
            .map((header) => header.split(';', 1)[0])
            .find((value) => sessionCookiePattern.test(value));
          await result.body?.cancel();
          if (!signedCookie) throw Error('Studio did not return a CLI session.');
          return signedCookie;
        }
        const failure = await result.json().catch(() => null);
        if (failure?.error === 'authorization_pending') continue;
        if (failure?.error === 'slow_down') {
          delay += 5000;
          continue;
        }
        if (failure?.error === 'expired_token') break;
        if (failure?.error === 'access_denied') throw Error('Device authorization was denied.');
        throw new StudioHttpError('POST', '/api/auth/device/token', result.status);
      }
      throw Error('Device authorization expired. Run pnpm clip login again.');
    },
    async account(email, password) {
      if (!cookie && email && password) {
        const response = await request(
          '/api/auth/sign-in/email',
          post({ email, password, rememberMe: false })
        );
        cookie = response.headers
          .getSetCookie()
          .map((header) => header.split(';', 1)[0])
          .join('; ');
        await response.body?.cancel();
      }
      if (!cookie) throw Error('Run pnpm clip login to authorize this CLI.');
      const session = await (await request('/api/auth/get-session')).json();
      if (!session?.user?.id) throw Error('Studio session expired. Run pnpm clip login again.');
      return session.user.id;
    },
    shorts: (body) => data('/api/studio/shorts', post(body)),
    enqueue: (projectId, body) =>
      data('/api/studio/projects/' + encodeURIComponent(projectId) + '/exports', post(body)),
    job: (id, signal) => data('/api/studio/exports/' + encodeURIComponent(id), undefined, signal),
    async download(id, sha256, destination) {
      const response = await request(
        '/api/studio/exports/' + encodeURIComponent(id) + '/artifacts/video.mp4'
      );
      const partial = destination + '.' + randomUUID() + '.part';
      const hash = createHash('sha256');
      try {
        await pipeline(
          response.body,
          new Transform({
            transform(chunk, _encoding, done) {
              hash.update(chunk);
              done(null, chunk);
            },
          }),
          createWriteStream(partial, { mode: 0o600, flags: 'wx' })
        );
        if (hash.digest('hex') !== sha256)
          throw Error('Downloaded MP4 checksum did not match Studio.');
        await rename(partial, destination);
      } finally {
        await rm(partial, { force: true });
      }
    },
  };
}
