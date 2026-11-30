import { bundle } from '@remotion/bundler';
import { selectComposition } from '@remotion/renderer';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { it, expect } from 'vitest';
import { hostRenderBundle } from './render-bundle-host';

it.skipIf(import.meta.env.MODE !== 'legacy-media')(
  'loads a default prebuilt composition and its public asset through the private mount',
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'studio-prebuilt-'));
    let host;
    try {
      const publicDir = join(dir, 'public'),
        entryPoint = join(dir, 'entry.js');
      await mkdir(publicDir);
      await writeFile(join(publicDir, 'dimensions.json'), JSON.stringify({ width: 318 }));
      await writeFile(
        entryPoint,
        `
      import {createElement} from 'react';
      import {Composition, registerRoot, staticFile, getStaticFiles} from 'remotion';
      registerRoot(() => createElement(Composition, {
        id: 'Prebuilt', component: () => null, fps: 25, durationInFrames: 10, width: 100, height: 100,
        calculateMetadata: async () => {
          const path = staticFile('dimensions.json');
          if (getStaticFiles().find(f => f.name === 'dimensions.json').src !== path) throw Error('Invalid static manifest');
          const response = await fetch(path);
          if (!response.ok) throw Error('Missing bundled asset');
          return await response.json();
        }
      }));`
      );
      const directory = await bundle({
        entryPoint,
        rootDir: process.cwd(),
        publicDir,
        outDir: join(dir, 'build'),
        webpackOverride: (c) => ({
          ...c,
          resolve: {
            ...c.resolve,
            modules: [resolve('node_modules'), ...(c.resolve?.modules ?? ['node_modules'])],
          },
        }),
      });
      host = await hostRenderBundle(directory);
      const index = await fetch(host.url);
      expect(index.headers.get('content-security-policy')).toContain("connect-src 'self';");
      const html = await index.text();
      const script = html.match(/<script src="([^"]*bundle\.js)"/)[1];
      expect((await fetch(new URL(script, host.url), { method: 'HEAD' })).status).toBe(200);
      for (const path of ['/bundle.js', '/public/dimensions.json'])
        expect((await fetch(new URL(path, host.url))).status).toBe(404);
      const composition = await selectComposition({
        serveUrl: host.url,
        id: 'Prebuilt',
        browserExecutable:
          process.env.REMOTION_BROWSER_EXECUTABLE ||
          (process.platform === 'darwin'
            ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
            : undefined),
      });
      expect(composition.width).toBe(318);
    } finally {
      await host?.close();
      await rm(dir, { recursive: true, force: true });
    }
  },
  60000
);
