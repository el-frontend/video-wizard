// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VoiceGenerator } from './voice-generator';
import { projectRequest } from '@/features/studio-projects/project-api';

vi.mock('@/features/studio-projects/project-api', () => ({ projectRequest: vi.fn() }));
const request = vi.mocked(projectRequest);
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('connects from the empty state and retains playback for saved takes after disconnecting', () => {
  render(
    <VoiceGenerator
      connected={false}
      initialClips={[{ id: 'previous', name: 'Locución anterior.mp3', durationMs: 1000 }]}
    />
  );
  expect(screen.getByRole('link', { name: 'Conectar en Ajustes' }).getAttribute('href')).toBe(
    '/settings'
  );
  expect(screen.getByLabelText('Escuchar Locución anterior.mp3').getAttribute('src')).toBe(
    '/api/studio/assets/previous'
  );
  expect(request).not.toHaveBeenCalled();
});
it('keeps the voice and settings across catalog pages and recovers the same paid request', async () => {
  const requests: Record<string, unknown>[] = [];
  request.mockImplementation(async (path, options) => {
    if (path.includes('/voices')) {
      const next = path.includes('?cursor=');
      return {
        voices: [
          {
            id: next ? 'b' : 'a',
            name: next ? 'Luz' : 'Nora',
            accent: '',
            description: '',
            previewUrl: null,
          },
        ],
        nextCursor: next ? null : 'second/page=',
      };
    }
    requests.push(JSON.parse(String(options?.body)));
    if (requests.length === 1) throw new Error('Respuesta interrumpida.');
    return { state: 'ready', asset: { id: 'saved', name: 'Locución.mp3', durationMs: 1200 } };
  });
  render(<VoiceGenerator connected initialClips={[]} />);
  await screen.findByRole('option', { name: 'Nora' });
  fireEvent.click(screen.getByRole('button', { name: 'Cargar más voces' }));
  await screen.findByRole('option', { name: 'Luz' });
  expect(screen.getByRole('option', { name: 'Nora' })).toBeDefined();
  fireEvent.change(screen.getByLabelText('Voz de ElevenLabs'), { target: { value: 'b' } });
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Tono de la locución' })).getByRole('button', {
      name: 'Expresivo',
    })
  );
  fireEvent.change(screen.getByLabelText('Velocidad'), { target: { value: '1.1' } });
  fireEvent.change(screen.getByLabelText('Texto de la locución'), {
    target: { value: 'Hola desde Cabina.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Generar audio' }));
  expect(await screen.findByRole('alert')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Consultar toma' }));
  expect(await screen.findByText('Toma guardada en Recursos.')).toBeDefined();
  expect(requests[0]).toMatchObject({
    voiceId: 'b',
    tone: 'expressive',
    speed: 1.1,
    text: 'Hola desde Cabina.',
  });
  expect(requests[0]).toEqual(requests[1]);
  expect(screen.getByRole('link', { name: 'Descargar MP3' }).getAttribute('download')).toBe(
    'Locución.mp3'
  );
  expect(screen.getByRole('link', { name: 'Usar en un proyecto' }).getAttribute('href')).toBe(
    '/assets/saved'
  );
});
