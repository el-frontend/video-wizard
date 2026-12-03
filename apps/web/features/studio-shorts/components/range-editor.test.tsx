// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LibraryEntrySchema } from '@workspace/video-project';
import { RangeEditor } from './range-editor';
import { useLibrary } from '@/features/studio-libraries/hooks/use-library';
vi.mock('@/features/studio-libraries/hooks/use-library', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/studio-libraries/hooks/use-library')>()),
  useLibrary: vi.fn(),
}));
afterEach(cleanup);
it('offers an eligible structural template in Shorts and submits its exact pin', () => {
  const template = LibraryEntrySchema.parse({
    kind: 'template',
    id: 'vertical',
    name: 'Cápsula',
    version: 2,
    engine: 'remotion',
    assetIds: [],
    manifest: { version: 1, props: {} },
    structure: {
      version: 1,
      canvas: { width: 1080, height: 1920, fps: 30 },
      scenes: [{ id: 'intro', durationMs: 800, layers: [] }],
      globalAudio: [],
      styleRef: null,
      slots: {},
    },
  });
  vi.mocked(useLibrary).mockReturnValue({ entries: [template], loading: false, error: undefined });
  const create = vi.fn();
  render(<RangeEditor duration={800} position={() => 0} create={create} busy={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Añadir a la selección' }));
  fireEvent.click(screen.getByText(/Diseño ·/));
  const option = screen.getByRole('option', { name: 'Cápsula · v2' }) as HTMLOptionElement;
  fireEvent.change(option.parentElement!, { target: { value: option.value } });
  fireEvent.click(screen.getByRole('button', { name: 'Crear proyecto' }));
  expect(create.mock.calls[0]?.[3]).toEqual({ id: 'vertical', version: 2 });
});

it('preserves both millisecond marks across a minute and restores them for editing', () => {
  vi.mocked(useLibrary).mockReturnValue({ entries: [], loading: false, error: undefined });
  const create = vi.fn();
  const props = {
    duration: 62000,
    position: () => 0,
    create,
    busy: false,
    storageKey: 'shorts-clock',
  };
  const view = render(<RangeEditor {...props} />);
  fireEvent.change(screen.getByLabelText('Entrada (s)'), { target: { value: '59.875' } });
  fireEvent.change(screen.getByLabelText('Salida (s)'), { target: { value: '60.125' } });
  fireEvent.click(screen.getByRole('button', { name: 'Añadir a la selección' }));
  view.unmount();
  render(<RangeEditor {...props} />);
  expect(screen.getByText('0:59.875 – 1:00.125')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Crear proyecto' }));
  expect(create.mock.calls[0]?.[0]).toEqual([
    expect.objectContaining({ startMs: 59875, endMs: 60125 }),
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Editar fragmento 1' }));
  expect((screen.getByLabelText('Entrada (s)') as HTMLInputElement).value).toBe('59.875');
});
