import { randomBytes, createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { tmpdir } from 'node:os';
import { resolveStudioDataDir, stageOwnedMedia } from '@workspace/render-contract/storage';
import type { LegacyRenderAdmission } from '@workspace/render-contract';
import { isAbsolute, join } from 'node:path';
import express from 'express';

export const bundlePublicPath = '/studio-build/';

/** Remotion's directory server binds all interfaces. Only its export browser needs these bytes. */
async function mountRenderBundle(app: express.Express, directory: string) {
  const mount = '/' + randomBytes(24).toString('hex') + '/';
  const index = await readFile(join(directory, 'index.html'), 'utf8');
  // A prebuilt Remotion bundle defaults to /. Rebase its local entry and public-file
  // metadata before hashing the inline scripts, keeping every file inside this mount.
  const html = index
    .replaceAll(bundlePublicPath, mount)
    .replace(/((?:src|href)=")\/(bundle\.js|favicon\.ico)"/g, `$1${mount}$2"`)
    .replace('window.remotion_publicPath = "/";', `window.remotion_publicPath = "${mount}";`)
    .replace(
      /((?:window\.remotion_(?:staticBase|publicFolderExists) = |"src":)")\/public(?=[/"])/g,
      `$1${mount}public`
    );
  const hashes = Array.from(
    html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi),
    (m) => "'sha256-" + createHash('sha256').update(m[1]!).digest('base64') + "'"
  );
  const policy =
    "default-src 'none'; script-src 'self' " +
    hashes.join(' ') +
    "; style-src 'unsafe-inline' 'self'; img-src 'self' blob: data:; font-src 'self' data:; media-src 'self' blob: data:; connect-src 'self'; worker-src blob: 'self'; base-uri 'none'; form-action 'none'";
  app.get(mount + 'index.html', (_req, res) =>
    res
      .set({ 'Cache-Control': 'no-store', 'Content-Security-Policy': policy })
      .type('html')
      .send(html)
  );
  app.use(mount, express.static(directory, { dotfiles: 'deny', index: false }));
  return mount + 'index.html';
}

async function listen(app: express.Express) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = (server.address() as AddressInfo).port;
  return {
    origin: 'http://127.0.0.1:' + port,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

export async function hostRenderBundle(directory: string) {
  const app = express().disable('x-powered-by');
  const index = await mountRenderBundle(app, directory);
  const host = await listen(app);
  return { url: host.origin + index, close: host.close };
}

// Remotion fails closed if another process claims the selected port before renderMedia.
async function decoderPort() {
  const reservation = createServer().listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = (reservation.address() as AddressInfo).port;
  await new Promise<void>((resolve) => reservation.close(() => resolve()));
  return port;
}

export async function hostOwnedMedia(
  ownerId: string,
  admission: LegacyRenderAdmission,
  signal: AbortSignal,
  serveUrl: string
) {
  const directory = await mkdtemp(join(tmpdir(), 'studio-legacy-'));
  const app = express().disable('x-powered-by');
  const add = async (
    name: string,
    asset: LegacyRenderAdmission['sourceAsset'] | NonNullable<LegacyRenderAdmission['logoAsset']>
  ) => {
    const file = join(directory, name);
    await stageOwnedMedia(resolveStudioDataDir(), ownerId, asset.hash, file, signal);
    const route = '/' + randomBytes(32).toString('hex');
    app.get(route, (_req, res) =>
      res.set('Cache-Control', 'no-store').type(asset.mediaType).sendFile(file)
    );
    return route;
  };
  let host: Awaited<ReturnType<typeof listen>> | undefined;
  const close = async () => {
    await host?.close();
    await rm(directory, { recursive: true, force: true });
  };
  try {
    const source = await add('source', admission.sourceAsset);
    const logo = admission.logoAsset && (await add('logo', admission.logoAsset));
    signal.throwIfAborted();
    const index = isAbsolute(serveUrl) ? await mountRenderBundle(app, serveUrl) : undefined;
    host = await listen(app);
    const sourceUrl = host.origin + source;
    let frameUrl: string | undefined;
    let port: number | undefined;
    if (index) {
      const route = '/' + randomBytes(32).toString('hex');
      port = await decoderPort();
      const endpoint = new URL('/proxy', 'http://127.0.0.1:' + port);
      endpoint.searchParams.set('src', sourceUrl);
      endpoint.searchParams.set('transparent', 'false');
      endpoint.searchParams.set('toneMapped', 'true');
      frameUrl = host.origin + route;
      // Only the time varies. Neither the media source nor the decoder is supplied by Chrome.
      app.get(route + '/:time', async (req, res) => {
        const time = req.params.time;
        if (
          Object.keys(req.query).length ||
          typeof time !== 'string' ||
          !/^\d+(?:\.\d+)?$/.test(time) ||
          Number(time) * 1000 >= admission.sourceAsset.durationMs
        ) {
          res.sendStatus(404);
          return;
        }
        try {
          const url = new URL(endpoint);
          url.searchParams.set('time', time);
          const frame = await fetch(url, { signal, redirect: 'error' });
          const type = frame.headers.get('content-type');
          if (!frame.ok || !frame.body || (type !== 'image/png' && type !== 'image/bmp')) {
            await frame.body?.cancel();
            throw Error('Fotograma no disponible.');
          }
          res.set('Cache-Control', 'no-store').type(type);
          await pipeline(
            Readable.fromWeb(frame.body as Parameters<typeof Readable.fromWeb>[0]),
            res,
            { signal }
          );
        } catch {
          if (!res.headersSent) res.sendStatus(502);
          else res.destroy();
        }
      });
    }
    signal.throwIfAborted();
    return {
      serveUrl: index ? host.origin + index : serveUrl,
      port,
      inputProps: {
        ...admission.inputProps,
        videoUrl: sourceUrl,
        ...(frameUrl && { frameUrl, sourceHasAudio: admission.sourceAsset.hasAudio }),
        brandKit: {
          ...admission.inputProps.brandKit,
          ...(logo && { logoUrl: host.origin + logo }),
        },
      },
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
