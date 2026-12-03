// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { EntryOf, ProjectRecord } from '@workspace/video-project';
import { exampleProject } from '@workspace/video-project/fixtures';
import { UseInProject } from './use-in-project';

vi.mock('@/lib/authenticated-fetch', () => ({
  authenticatedFetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('applies the selected brand edition on the revision confirmed after a conflict', async () => {
  const edition: EntryOf<'brand'> = {
    kind: 'brand',
    id: 'marca',
    version: 4,
    name: 'Marca',
    values: { colors: { accent: '#445566' } },
    assetIds: [],
  };
  const base: ProjectRecord = {
    ownerId: 'owner',
    document: exampleProject(),
    revision: 'v1',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const latest = {
    ...base,
    revision: 'v2',
    document: { ...base.document, title: 'Edición concurrente' },
  };
  const saves: { baseRevision: string; document: ProjectRecord['document'] }[] = [];
  const ok = (data: unknown) => Response.json({ success: true, data });
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url, opts) => {
      if (url === '/api/studio/projects') return ok({ items: [base.document], nextCursor: null });
      if (String(url).includes('/libraries/brand')) return ok([edition]);
      if (opts?.method === 'PUT') {
        const request = JSON.parse(String(opts.body));
        saves.push(request);
        if (saves.length === 1)
          return Response.json(
            { success: false, error: 'Conflicto', current: latest },
            { status: 409 }
          );
        return ok({ ...latest, revision: 'v3', document: request.document });
      }
      return ok(base);
    })
  );
  render(<UseInProject ownerId={base.ownerId} material={edition} />);
  const projectChoice = await screen.findByRole('option', {
    name: new RegExp(base.document.title),
  });
  fireEvent.change(projectChoice.parentElement!, { target: { value: base.document.id } });
  const apply = screen.getByRole('button', {
    name: 'Aplicar marca al montaje',
  }) as HTMLButtonElement;
  await waitFor(() => expect(apply.disabled).toBe(false));
  fireEvent.click(apply);
  expect((await screen.findByRole('alert')).textContent).toContain('El proyecto cambió');
  expect(saves).toHaveLength(1);
  fireEvent.click(apply);
  await screen.findByRole('link', { name: 'Abrir diseñador' });
  expect(saves.map((s) => s.baseRevision)).toEqual(['v1', 'v2']);
  expect(saves[1]?.document).toMatchObject({
    title: latest.document.title,
    scenes: latest.document.scenes,
    brandSnapshot: { ref: { id: edition.id, version: 4 }, values: edition.values },
  });
});
