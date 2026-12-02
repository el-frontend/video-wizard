import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import type { AssetRecord } from '@workspace/video-project';
import type { AssetService } from './asset-service';
import { CliSourceService } from './cli-source';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function fixture() {
  const ingest = vi.fn<AssetService['ingest']>(async (ownerId, source) => {
    const hash = createHash('sha256');
    for await (const chunk of source.stream) {
      hash.update(chunk);
    }
    return {
      id: randomUUID(),
      ownerId,
      name: source.filename,
      locator: 'asset',
      hash: hash.digest('hex'),
      mediaType: source.mediaType,
      hasAudio: false,
      durationMs: 1000,
    } satisfies AssetRecord;
  });
  const download = vi.fn();
  return { ingest, download, service: new CliSourceService({ ingest }, { download }) };
}

it('opens a large source on the Studio filesystem and fences it to the account directory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-cli-source-'));
  vi.stubEnv('STUDIO_CLI_IMPORT_DIR', root);
  const owner = randomUUID();
  const directory = join(root, owner);
  const outside = join(root, 'outside.mp4');
  const local = join(directory, 'large.mp4');
  const link = join(directory, 'escape.mp4');
  const parentLink = join(directory, 'other-account');
  const { ingest, service } = fixture();
  const signal = new AbortController().signal;
  try {
    await mkdir(directory);
    await writeFile(local, Buffer.alloc(11 * 1024 * 1024));
    await writeFile(outside, 'outside');
    await symlink(outside, link);
    await symlink(root, parentLink);
    const asset = await service.local(owner, local, signal);
    expect(asset.hash).toBe(
      createHash('sha256')
        .update(await readFile(local))
        .digest('hex')
    );
    expect(asset).not.toHaveProperty('locator');
    await expect(service.local(randomUUID(), local, signal)).rejects.toThrow(/directorio/);
    await expect(service.local(owner, link, signal)).rejects.toThrow(/directorio/);
    await expect(service.local(owner, join(parentLink, 'outside.mp4'), signal)).rejects.toThrow(
      /directorio/
    );
    expect(ingest).toHaveBeenCalledTimes(3);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('only fetches explicitly authorized HTTPS origins and rejects redirects', async () => {
  vi.stubEnv('STUDIO_CLI_VIDEO_ORIGINS', 'https://media.example.test');
  const fetcher = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
  vi.stubGlobal('fetch', fetcher);
  const owner = randomUUID();
  const { download, ingest, service } = fixture();
  const signal = new AbortController().signal;
  const url = 'https://media.example.test/video.mp4';
  await expect(service.url(owner, 'https://other.example.test/video.mp4', signal)).rejects.toThrow(
    /autorizado/
  );
  await expect(service.url(owner, 'http://media.example.test/video.mp4', signal)).rejects.toThrow(
    /autorizado/
  );
  expect(fetcher).not.toHaveBeenCalled();
  expect((await service.url(owner, url, signal)).hash).toBe(
    createHash('sha256')
      .update(new Uint8Array([1, 2, 3]))
      .digest('hex')
  );
  expect(fetcher).toHaveBeenCalledWith(
    new URL(url),
    expect.objectContaining({ redirect: 'error' })
  );
  fetcher.mockRejectedValueOnce(new TypeError('redirect forbidden'));
  await expect(service.url(owner, url, signal)).rejects.toThrow(/descargar/);
  expect(ingest).toHaveBeenCalledTimes(1);
  const youtube = 'https://youtu.be/jNQXAC9IVRw';
  await service.url(owner, youtube, signal);
  expect(download).toHaveBeenCalledWith(owner, youtube);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
