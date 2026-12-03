// @vitest-environment jsdom
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/authenticated-fetch', () => ({
  authenticatedFetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
}));
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { initialTemplates } from '@/server/services/studio/initial-templates';
import type { AssetDescriptor, EntryOf, LibraryRef } from '@workspace/video-project';
import { InstantiateForm, TemplateEditor } from './template-editor';
import { AssetBrowser, LibraryBrowser } from './library-browser';
import { AssetDetail } from './asset-detail';
import { useLibrary } from '../hooks/use-library';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('renders the template itself and refreshes the preview with the same inputs used for creation', async () => {
  const entry = initialTemplates('hyperframes')[1]!;
  const style = {
    kind: 'style',
    id: 'prensa',
    version: 3,
    name: 'Prensa',
    tokens: {},
    assetIds: [],
  };
  const brand = { kind: 'brand', id: 'marca', version: 2, name: 'Firma', values: {}, assetIds: [] };
  const previews: Record<string, unknown>[] = [],
    creations: Record<string, unknown>[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url, init) => {
      const path = String(url);
      if (path.endsWith('/preview') && init?.method === 'POST') {
        const input = JSON.parse(String(init.body));
        previews.push(input);
        return Response.json({
          instance: input.instance,
          origin: 'https://preview.example.test',
          ticket: 'test',
        });
      }
      if (path.endsWith('/instantiate')) {
        creations.push(JSON.parse(String(init?.body)));
        return Response.json({ success: true, data: { document: { id: 'project' } } });
      }
      const data = path.includes('/style') ? [style] : path.includes('/brand') ? [brand] : [entry];
      return Response.json({ success: true, data });
    })
  );
  const view = render(<LibraryBrowser kind="template" initialId={entry.id} ownerId="owner" />);
  const choose = await screen.findByLabelText('Estilo inicial');
  await screen.findByRole('option', { name: 'Prensa · v3' });
  await waitFor(() => expect(previews.length).toBeGreaterThan(0));
  expect(view.container.querySelector('.cb-spec-photo')).toBeNull();
  fireEvent.change(choose, { target: { value: JSON.stringify([style.id, style.version]) } });
  fireEvent.change(screen.getByLabelText('Marca inicial'), {
    target: { value: JSON.stringify([brand.id, brand.version]) },
  });
  fireEvent.change(screen.getByLabelText('titular'), { target: { value: 'Nueva apertura' } });
  const expected = {
    styleRef: { id: style.id, version: style.version },
    brandRef: { id: brand.id, version: brand.version },
    content: { titular: 'Nueva apertura' },
  };
  await waitFor(() => expect(previews.at(-1)?.template).toEqual(expected));
  expect(creations).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Crear proyecto desde plantilla' }));
  await waitFor(() =>
    expect(creations).toEqual([
      { ...expected, templateRef: { id: entry.id, version: entry.version }, engine: entry.engine },
    ])
  );
  fireEvent.change(choose, { target: { value: '' } });
  await waitFor(() =>
    expect(previews.at(-1)?.template).toEqual({
      brandRef: expected.brandRef,
      content: expected.content,
    })
  );
});

it.each(['install', 'publish'] as const)(
  'uses the new template version on the same unfiltered page after %s',
  async (action) => {
    const template = initialTemplates()[0]!;
    let entries = action === 'install' ? [] : [template];
    const calls: LibraryRef[] = [];
    const ok = (value: unknown) => Response.json({ success: true, data: value });
    let releaseVerification!: () => void;
    const verification = new Promise<void>((resolve) => {
      releaseVerification = resolve;
    });
    let written = false;
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (url, options) => {
        const path = String(url);
        if (path.endsWith('/preview') && options?.method === 'POST') {
          return Response.json({
            instance: JSON.parse(String(options.body)).instance,
            origin: 'https://preview.example.test',
            ticket: 'test',
          });
        }
        if (options?.method === 'POST') {
          if (path.endsWith('/instantiate')) {
            calls.push(JSON.parse(String(options.body)).templateRef);
            return ok({ document: { id: 'project' } });
          }
          const next =
            action === 'install'
              ? template
              : (JSON.parse(String(options.body)) as EntryOf<'template'>);
          entries = [next, ...entries];
          written = true;
          return ok(next);
        }
        if (path.startsWith('/api/studio/libraries/template')) {
          const rows = [...entries];
          if (written && path.includes('verified=1')) await verification;
          return ok(rows);
        }
        return ok([]);
      })
    );
    render(<LibraryBrowser kind="template" initialId={template.id} ownerId="owner" />);
    const targetVersion = action === 'install' ? 1 : 2;
    if (action === 'install') {
      const install = await screen.findByRole('button', { name: 'Instalar catálogo inicial' });
      await act(async () => {});
      fireEvent.click(install);
    } else {
      await screen.findByRole('button', { name: 'Crear proyecto desde plantilla' });
      fireEvent.click(screen.getByRole('button', { name: 'Editar plantilla' }));
      fireEvent.click(screen.getByRole('button', { name: 'Publicar plantilla' }));
      await screen.findByText('Short con subtítulos · v2 publicada.');
      fireEvent.click(await screen.findByRole('button', { name: 'Usar plantilla' }));
    }
    await screen.findByRole('heading', { name: template.name });
    expect(await screen.findByText('Comprobando la plantilla…')).toBeTruthy();
    await act(async () => {
      releaseVerification();
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Crear proyecto desde plantilla' }));
    await waitFor(() => expect(calls).toEqual([{ id: template.id, version: targetVersion }]));
    expect((screen.getByLabelText('Versión de biblioteca') as HTMLSelectElement).value).toBe(
      String(targetVersion)
    );
  }
);

it.each([undefined, 'remotion'] as const)(
  'ignores a late response from an earlier catalog generation for engine %s',
  async (engine) => {
    const template = initialTemplates()[0]!;
    let completeOld!: (response: Response) => void;
    const old = new Promise<Response>((resolve) => {
      completeOld = resolve;
    });
    const read = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(old)
      .mockResolvedValueOnce(Response.json({ success: true, data: [template] }));
    vi.stubGlobal('fetch', read);
    const hook = renderHook(({ generation }) => useLibrary('template', engine, { generation }), {
      initialProps: { generation: 0 },
    });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    hook.rerender({ generation: 1 });
    await waitFor(() => expect(hook.result.current.entries).toEqual([template]));
    await act(async () => {
      completeOld(Response.json({ success: true, data: [] }));
    });
    expect(hook.result.current.entries).toEqual([template]);
    expect(hook.result.current.loading).toBe(false);
  }
);

it.each(['remotion', 'hyperframes'] as const)(
  'labels and sends %s when publishing and instantiating',
  async (engine) => {
    const label = 'Motor · ' + (engine === 'remotion' ? 'Remotion' : 'HyperFrames');
    const publish = vi.fn(async () => {});
    const submitted: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (_url, options) => {
        if (options?.method === 'POST') {
          submitted.push(JSON.parse(String(options.body)).engine);
          return Response.json({ success: true, data: { document: { id: 'created' } } });
        }
        return Response.json({ success: true, data: [] });
      })
    );
    const form = render(<TemplateEditor engine={engine} nextVersion={1} publish={publish} />);
    expect(screen.getByText(label)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Prueba' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar plantilla' }));
    expect(publish).toHaveBeenCalledWith(
      '/api/studio/libraries/template',
      expect.objectContaining({ engine })
    );
    form.unmount();
    render(<InstantiateForm entry={initialTemplates(engine)[0]!} />);
    expect(screen.getByText(label)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Crear proyecto desde plantilla' }));
    await waitFor(() => expect(submitted).toEqual([engine]));
  }
);

it('switches between image, video and audio previews with a download fallback', async () => {
  const assets = [
    { id: 'image', name: 'Logo', mediaType: 'image/png', width: 100, height: 100 },
    { id: 'video', name: 'Clip', mediaType: 'video/mp4', durationMs: 2000 },
    { id: 'audio', name: 'Música', mediaType: 'audio/mpeg', durationMs: 1000 },
  ].map((asset): AssetDescriptor => ({ ...asset, hash: 'a'.repeat(64), ownerId: 'owner' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) =>
      Response.json({
        success: true,
        data: { items: String(url).includes('/assets?') ? assets : [], nextCursor: null },
      })
    )
  );
  const gallery = render(<AssetBrowser />);
  for (const asset of assets) {
    expect(
      (await screen.findByRole('link', { name: 'Vista previa de ' + asset.name })).getAttribute(
        'href'
      )
    ).toBe('/assets/' + asset.id);
  }
  gallery.unmount();
  const preview = render(<AssetDetail asset={assets[0]!} />);
  expect(screen.getByRole('img', { name: 'Logo' }).getAttribute('src')).toMatch(
    /\/api\/studio\/assets\/image$/
  );
  preview.rerender(<AssetDetail asset={assets[1]!} />);
  expect(screen.queryByRole('img', { name: 'Logo' })).toBeNull();
  expect(screen.getByLabelText('Clip', { selector: 'video' }).tagName).toBe('VIDEO');
  preview.rerender(<AssetDetail asset={assets[2]!} />);
  expect(screen.queryByLabelText('Clip', { selector: 'video' })).toBeNull();
  const audio = screen.getByLabelText('Música', { selector: 'audio' });
  expect(audio.tagName).toBe('AUDIO');
  fireEvent.error(audio);
  expect(screen.getByRole('alert').textContent).toContain('Descargar archivo');
});

it('previews the unsaved brand name and accent while keeping the saved edition intact', async () => {
  const brand: EntryOf<'brand'> = {
    kind: 'brand',
    id: 'marca',
    version: 1,
    name: 'Marca original',
    values: { colors: { accent: '#aa3333' } },
    assetIds: [],
  };
  const read = vi.fn<typeof fetch>(async (url) => {
    const items = String(url).includes('/libraries/brand')
      ? [brand]
      : { items: [], nextCursor: null };
    return Response.json({ success: true, data: items });
  });
  vi.stubGlobal('fetch', read);
  const view = render(<LibraryBrowser kind="brand" initialId={brand.id} ownerId="owner" />);
  const name = await screen.findByLabelText('Nombre');
  fireEvent.change(name, { target: { value: 'Otra firma' } });
  fireEvent.change(screen.getByLabelText('Color de acento'), { target: { value: '#234567' } });
  const sample = view.container.querySelector<HTMLElement>('.cb-spec-brand')!;
  expect(sample.textContent).toContain('Otra firma');
  expect(sample.style.getPropertyValue('--cb-spec-accent')).toBe('#234567');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Marca original');
  expect(read.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
});
