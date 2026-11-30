// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { exampleProject } from '@workspace/video-project/fixtures';
import { afterEach, expect, it, vi } from 'vitest';
import { CaptionEditor } from './caption-editor';

vi.mock('@/features/studio-projects/project-api', () => ({
  projectRequest: async () => [],
}));

afterEach(() => {
  cleanup();
  if (vi.isFakeTimers()) {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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

async function downloadCaption(format: 'SRT' | 'VTT', headline?: string) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const createObjectURL = vi.fn<(blob: Blob) => string>().mockReturnValue('blob:captions');
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = vi.fn();
    }
  );
  let filename: string | undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    filename = this.download;
  });

  const project = exampleProject();
  const scene = project.scenes[0]!;
  const captions = scene.layers.find((layer) => layer.type === 'captions');
  if (!captions) throw new Error('Missing captions fixture');
  await act(async () => {
    render(
      <CaptionEditor
        scene={{ ...scene, editorial: headline === undefined ? undefined : { headline } }}
        layer={{
          ...captions,
          endMs: 61_000,
          cues: [{ id: 'cue', startMs: 59_875, endMs: 60_125, text: '¿Qué pasó?\nOtra línea.' }],
        }}
        engine={project.engine}
        selectedId={null}
        localMs={0}
        onSeek={vi.fn()}
        onCommand={vi.fn()}
      />
    );
  });
  fireEvent.click(screen.getByRole('button', { name: 'Exportar ' + format }));
  const blob = createObjectURL.mock.calls[0]?.[0];
  if (!blob) throw new Error('Missing caption download');
  return { filename, blob };
}

it.each([
  {
    format: 'SRT',
    filename: 'Edición Café.srt',
    mime: 'application/x-subrip',
    text: '1\n00:00:59,875 --> 00:01:00,125\n¿Qué pasó?\nOtra línea.\n',
  },
  {
    format: 'VTT',
    filename: 'Edición Café.vtt',
    mime: 'text/vtt',
    text: 'WEBVTT\n\n1\n00:00:59.875 --> 00:01:00.125\n¿Qué pasó?\nOtra línea.\n',
  },
] as const)(
  'exports $format using the scene headline',
  async ({ format, filename, mime, text }) => {
    const download = await downloadCaption(format, '  Edición / Café  ');
    expect(download.filename).toBe(filename);
    expect(download.blob.type).toBe(mime);
    const contents = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(download.blob);
    });
    expect(contents).toBe(text);
  }
);

it.each([
  { format: 'SRT', headline: '', filename: 'subtitulos.srt' },
  { format: 'VTT', headline: ' / : * ? ... ', filename: 'subtitulos.vtt' },
  { format: 'VTT', headline: undefined, filename: 'subtitulos.vtt' },
] as const)('uses $filename for the headline $headline', async ({ format, headline, filename }) => {
  expect((await downloadCaption(format, headline)).filename).toBe(filename);
});

it('keeps long Unicode filenames within 255 bytes including the extension', async () => {
  const { filename } = await downloadCaption('VTT', 'Café '.repeat(70));
  expect(filename).toMatch(/^Café .+\.vtt$/u);
  expect(new TextEncoder().encode(filename).length).toBeLessThanOrEqual(255);
  expect(filename).not.toContain('\uFFFD');
});
