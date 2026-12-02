import { spawn } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative, sep } from 'node:path';
import { AssetDescriptorSchema } from '@workspace/video-project';
import { extractVideoId } from '@/features/video/lib/youtube';
import { ValidationError } from '@/server/lib/utils';
import { packagesDirectory } from './catalog-source';
import type { AssetService } from './asset-service';
import type { ShortSourceService } from './short-source';

const videoTypes = new Map([
  ['.mp4', 'video/mp4'],
  ['.m4v', 'video/mp4'],
  ['.mov', 'video/quicktime'],
  ['.webm', 'video/webm'],
  ['.mkv', 'video/x-matroska'],
]);
const maximumDownload = 2 * 1024 * 1024 * 1024;

function outside(path: string) {
  return !path || path === '..' || path.startsWith('..' + sep) || isAbsolute(path);
}

async function* downloadBytes(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximumDownload) throw new ValidationError('El video remoto supera los 2 GiB.');
      yield value;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export class CliSourceService {
  constructor(
    private assets: Pick<AssetService, 'ingest'>,
    private shorts: Pick<ShortSourceService, 'download'>
  ) {}

  async local(owner: string, path: string, signal: AbortSignal) {
    const configuredRoot = process.env.STUDIO_CLI_IMPORT_DIR;
    if (!configuredRoot || !isAbsolute(configuredRoot)) {
      throw new ValidationError('Configura STUDIO_CLI_IMPORT_DIR para importar rutas locales.');
    }
    const mediaType = videoTypes.get(extname(path).toLowerCase());
    if (!isAbsolute(path) || path.includes('\0') || !mediaType) {
      throw new ValidationError('Usa una ruta absoluta a un video compatible.');
    }

    const invalidPath = () =>
      new ValidationError('El video debe estar en el directorio de importación de tu cuenta.');
    const root = await realpath(configuredRoot).catch(() => {
      throw invalidPath();
    });
    const accountRoot = join(root, owner);
    const source = relative(accountRoot, path);
    if (outside(source)) throw invalidPath();

    const reader = spawn(
      'python3',
      [join(packagesDirectory(), '../apps/web/scripts/read-cli-source.py'), accountRoot, source],
      { signal, stdio: ['ignore', 'pipe', 'ignore'] }
    );
    let exited = false;
    const completed = new Promise<boolean>((resolve) => {
      reader.once('error', () => resolve(false));
      reader.once('close', (code) => {
        exited = true;
        resolve(code === 0);
      });
    });
    async function* bytes() {
      try {
        for await (const chunk of reader.stdout) yield chunk;
      } catch {
        throw invalidPath();
      }
      if (!(await completed)) throw invalidPath();
    }

    try {
      const asset = await this.assets.ingest(owner, {
        filename: basename(path),
        mediaType,
        stream: bytes(),
      });
      return AssetDescriptorSchema.strip().parse(asset);
    } finally {
      if (!exited) reader.kill();
      await completed;
    }
  }

  async url(owner: string, input: string, signal: AbortSignal) {
    if (extractVideoId(input)) return this.shorts.download(owner, input);

    const url = URL.parse(input);
    const allowed = (process.env.STUDIO_CLI_VIDEO_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim());
    if (
      !url ||
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !allowed.includes(url.origin)
    ) {
      throw new ValidationError('Usa una URL de YouTube o un origen HTTPS autorizado para el CLI.');
    }
    const filename = basename(url.pathname);
    const extensionType = videoTypes.get(extname(filename).toLowerCase());
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(15 * 60 * 1000)]),
      });
    } catch {
      throw new ValidationError('No se pudo descargar el video desde la URL autorizada.');
    }
    const declaredType = response.headers
      .get('content-type')
      ?.split(';', 1)[0]
      ?.trim()
      .toLowerCase();
    const mediaType =
      extensionType ?? [...videoTypes.values()].find((type) => type === declaredType);
    if (
      !response.ok ||
      !response.body ||
      !mediaType ||
      Number(response.headers.get('content-length')) > maximumDownload
    ) {
      await response.body?.cancel();
      throw new ValidationError('La URL debe devolver un video compatible de hasta 2 GiB.');
    }
    try {
      const asset = await this.assets.ingest(owner, {
        filename: filename || 'source',
        mediaType,
        stream: downloadBytes(response.body),
      });
      return AssetDescriptorSchema.strip().parse(asset);
    } finally {
      await response.body.cancel().catch(() => {});
    }
  }
}
