// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { projectRequest } from '@/features/studio-projects/project-api';
import { ExportPanel } from './export-panel';
vi.mock('@/features/studio-projects/project-api', () => ({
  projectRequest: vi.fn(),
  projectsUrl: '/api/studio/projects',
}));
afterEach(cleanup);
it('labels older revisions and reuses the exact admission key after a lost response', async () => {
  const keys: string[] = [];
  const receipt = {
    id: 'abc',
    revision: 'original',
    engine: 'remotion',
    status: 'completed',
    progress: 100,
    artifacts: [{ name: 'video.mp4', url: '/owned/file' }],
  };
  vi.mocked(projectRequest).mockImplementation(async (_url, opts) => {
    if (!opts?.method) return [receipt];
    keys.push(JSON.parse(String(opts.body)).idempotencyKey);
    if (keys.length === 1) throw Error('Conexión interrumpida.');
    return receipt;
  });
  const view = render(<ExportPanel projectId="project" revision="current" disabled={false} />);
  const panel = view.container.querySelector('details')!;
  await act(async () => {
    panel.open = true;
    fireEvent(panel, new Event('toggle'));
  });
  expect(await screen.findByText(/Completada · Revisión anterior/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Descargar MP4' }).getAttribute('href')).toBe(
    '/owned/file'
  );
  const button = screen.getByRole('button', { name: 'Exportar revisión guardada' });
  fireEvent.click(button);
  expect(await screen.findByRole('alert')).toBeTruthy();
  fireEvent.click(button);
  await waitFor(() => expect(keys).toHaveLength(2));
  expect(keys[1]).toBe(keys[0]);
});

it('recovers a running export after a 503 and stops polling on completion or close', async () => {
  vi.useFakeTimers();
  const job = { id: 'job', revision: 'saved', engine: 'remotion', progress: 30, artifacts: [] };
  const read = vi
    .mocked(projectRequest)
    .mockReset()
    .mockResolvedValueOnce([{ ...job, status: 'running' }])
    .mockRejectedValueOnce(Error('503 temporal'))
    .mockResolvedValueOnce([
      { ...job, status: 'completed', artifacts: [{ name: 'video.mp4', url: '/file' }] },
    ])
    .mockRejectedValueOnce(Error('503 temporal'));
  const view = render(<ExportPanel projectId="project" revision="saved" disabled={false} />);
  const panel = view.container.querySelector('details')!;
  const toggle = (open: boolean) =>
    act(async () => {
      panel.open = open;
      fireEvent(panel, new Event('toggle'));
    });
  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  try {
    await toggle(true);
    expect(screen.getByText('Exportando')).toBeTruthy();
    await advance(1000);
    expect(screen.getByRole('alert').textContent).toContain('503');
    await advance(8000);
    expect(screen.getByRole('link', { name: 'Descargar MP4' }).getAttribute('href')).toBe('/file');
    expect(screen.queryByRole('alert')).toBeNull();
    await advance(20000);
    expect(read).toHaveBeenCalledTimes(3);
    await toggle(false);
    await toggle(true);
    expect(screen.getByRole('alert')).toBeTruthy();
    await toggle(false);
    await advance(20000);
    expect(read).toHaveBeenCalledTimes(4);
  } finally {
    view.unmount();
    vi.useRealTimers();
  }
});

it('exports the revision returned by save and export', async () => {
  const prepare = vi.fn().mockResolvedValue({ revision: 'newly-saved' });
  const request = vi
    .mocked(projectRequest)
    .mockReset()
    .mockImplementation(async (_url, options) =>
      options?.method === 'POST'
        ? {
            id: 'new-job',
            revision: 'newly-saved',
            engine: 'remotion',
            status: 'queued',
            artifacts: [],
          }
        : []
    );
  const { container } = render(
    <ExportPanel
      projectId="project"
      revision="old-revision"
      disabled={false}
      prepare={prepare}
      dirty
    />
  );
  const panel = container.querySelector('details')!;
  await act(async () => {
    panel.open = true;
    fireEvent(panel, new Event('toggle'));
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar y exportar' }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      '/api/studio/projects/project/exports',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"baseRevision":"newly-saved"'),
      })
    )
  );
  expect(prepare).toHaveBeenCalledOnce();
});
