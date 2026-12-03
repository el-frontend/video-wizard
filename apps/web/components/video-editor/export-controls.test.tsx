// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useFullVideoExport } from '@/features/video/hooks/use-full-video-export';
import { ExportControls } from './ExportControls';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('@/lib/authenticated-fetch', () => ({
  authenticatedFetch: send,
  workspaceIdentity: () => ({ signal: new AbortController().signal }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const subtitles = [{ id: 1, start: 59.875, end: 60.125, text: '¿Qué tal?' }];
function FullVideoExport() {
  const controls = useFullVideoExport({
    sourceAssetId: 'owned-source',
    sourceDurationMs: 62000,
    subtitles,
    template: 'modern',
  });
  return <ExportControls {...controls} />;
}

it('submits the measured source and seconds to the render queue and links to its receipt', async () => {
  send.mockResolvedValue(
    Response.json({ success: true, data: { jobId: 'owned-job' } }, { status: 202 })
  );
  render(<FullVideoExport />);
  fireEvent.click(screen.getByRole('button', { name: 'Exportar vídeo completo' }));
  expect((await screen.findByRole('link', { name: 'Ver trabajo' })).getAttribute('href')).toBe(
    '/jobs/owned-job'
  );
  expect(send).toHaveBeenCalledTimes(1);
  const [url, options] = send.mock.calls[0]!;
  expect(url).toBe('/api/render-with-subtitles');
  expect(JSON.parse(options.body)).toEqual({
    sourceAssetId: 'owned-source',
    sourceDurationMs: 62000,
    subtitles,
    template: 'modern',
    aspectRatio: '9:16',
  });
});

it('shows a readable error when an upload limit returns HTML', async () => {
  send.mockResolvedValue(new Response('<h1>Too large</h1>', { status: 413 }));
  render(<FullVideoExport />);
  fireEvent.click(screen.getByRole('button', { name: 'Exportar vídeo completo' }));
  expect((await screen.findByRole('alert')).textContent).toBe(
    'El envío supera el tamaño permitido para esta exportación.'
  );
});
