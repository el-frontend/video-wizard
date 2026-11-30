// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { exampleProject } from '@workspace/video-project/fixtures';
import { afterEach, expect, it, vi } from 'vitest';
import { CaptionEditor } from './caption-editor';

vi.mock('@/features/studio-projects/project-api', () => ({
  projectRequest: async () => [],
}));

afterEach(cleanup);

function openEditor() {
  const scene = exampleProject().scenes[0]!;
  const layer = scene.layers.find((item) => item.type === 'captions')!;
  const onCommand = vi.fn();
  render(
    <CaptionEditor
      scene={scene}
      layer={layer}
      engine="remotion"
      selectedId={null}
      localMs={0}
      onSeek={vi.fn()}
      onCommand={onCommand}
    />
  );
  return onCommand;
}

function upload(name: string, text: () => Promise<string>) {
  const file = Object.assign(new File([], name), { text });
  fireEvent.change(screen.getByLabelText('Importar SRT/VTT'), { target: { files: [file] } });
}

const srt = '1\n00:00:00,000 --> 00:00:01,000\nUno';
const vtt = 'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nUno\n\n00:00:01.000 --> 00:00:02.000\nDos';

it.each([
  ['one.srt', srt, 'Se importó 1 subtítulo.', ['Uno']],
  ['two.vtt', vtt, 'Se importaron 2 subtítulos.', ['Uno', 'Dos']],
] as const)(
  'announces the imported count for %s and replaces the cues',
  async (name, text, message, labels) => {
    const onCommand = openEditor();
    upload(name, async () => text);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(message));
    expect(onCommand).toHaveBeenCalledExactlyOnceWith({
      type: 'set-captions',
      sceneId: 'intro',
      layerId: 'captions',
      cues: labels.map((label) => expect.objectContaining({ text: label })),
    });
  }
);

it('reports a malformed file and leaves the current cues in place', async () => {
  const onCommand = openEditor();
  upload('invalid.vtt', async () => 'malformed input');
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('Falta la cabecera WEBVTT.')
  );
  expect(onCommand).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /Hola/ })).toBeTruthy();
});

it('ignores an earlier import that finishes after the newer one', async () => {
  const onCommand = openEditor();
  const earlier = Promise.withResolvers<string>();
  upload('slow.srt', () => earlier.promise);
  upload('fast.vtt', async () => vtt);
  await waitFor(() => expect(onCommand).toHaveBeenCalledTimes(1));
  await act(async () => earlier.resolve(srt));
  expect(onCommand).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('status').textContent).toBe('Se importaron 2 subtítulos.');
});
