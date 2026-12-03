// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SubtitleEditor } from './subtitle-editor';

afterEach(cleanup);

const subtitles = [
  { start: 59.875, end: 60.125, text: 'Primero' },
  { start: 59.876, end: 60.126, text: 'Segundo' },
];

it('shows distinct millisecond timestamps across a minute boundary', () => {
  render(<SubtitleEditor subtitles={subtitles} onSubtitlesChange={vi.fn()} />);

  expect(screen.getByText('00:59.875 → 01:00.125')).toBeTruthy();
  expect(screen.getByText('00:59.876 → 01:00.126')).toBeTruthy();
});

it('keeps the source timestamps when editing subtitle text', () => {
  const onSubtitlesChange = vi.fn();
  render(<SubtitleEditor subtitles={subtitles} onSubtitlesChange={onSubtitlesChange} />);
  fireEvent.click(screen.getByText('Primero'));
  fireEvent.change(screen.getByDisplayValue('Primero'), { target: { value: 'Editado' } });

  expect(onSubtitlesChange).toHaveBeenCalledExactlyOnceWith([
    { ...subtitles[0], text: 'Editado' },
    subtitles[1],
  ]);
});

it('saves edited fractional seconds across a minute and rejects reversed timing', () => {
  const changed = vi.fn();
  const cue = {
    start: 59.875,
    end: 60.125,
    text: '¿Qué tal?',
    words: [{ word: 'tal', start: 59.876, end: 60.125 }],
  };
  render(<SubtitleEditor subtitles={[cue]} onSubtitlesChange={changed} sourceDurationMs={62000} />);
  fireEvent.click(screen.getByText('¿Qué tal?'));
  const start = screen.getByLabelText('Entrada (s)');
  const end = screen.getByLabelText('Salida (s)');
  const save = screen.getByRole('button', { name: 'Guardar tiempos' });
  fireEvent.change(start, { target: { value: '60.126' } });
  fireEvent.click(save);
  expect(changed).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toContain('posterior');
  fireEvent.change(start, { target: { value: '59.876' } });
  fireEvent.change(end, { target: { value: '60.126' } });
  fireEvent.click(save);
  expect(changed).toHaveBeenCalledExactlyOnceWith([{ ...cue, start: 59.876, end: 60.126 }]);
});
