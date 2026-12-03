import {
  applyCommand,
  CaptionCueSchema,
  ProjectDraftSchema,
  type CaptionCue,
} from '@workspace/video-project';
import { exampleProject } from '@workspace/video-project/fixtures';
import { expect, it } from 'vitest';
import { editCaptions } from './caption-editing';
import { parseCaptionFile, serializeCaptionFile, serializeProjectCaptions } from './caption-files';

function savedCues(cues: CaptionCue[]) {
  const project = applyCommand(exampleProject(), {
    type: 'set-captions',
    sceneId: 'intro',
    layerId: 'captions',
    cues,
  });
  const saved = ProjectDraftSchema.parse(JSON.parse(JSON.stringify(project)));
  const layer = saved.scenes[0]?.layers.find((item) => item.type === 'captions');
  if (!layer) throw new Error('Missing saved captions');
  return layer.cues;
}

it.each(['srt', 'vtt'] as const)(
  'round trips integer milliseconds and multiline Spanish in %s',
  (format) => {
    const cues = [{ id: 'a', startMs: 3745123, endMs: 3745999, text: '¡Qué día!\n¿Dónde está?' }];
    const file = serializeCaptionFile(cues, format);
    expect(file).toContain(format === 'srt' ? '01:02:25,123' : '01:02:25.123');
    expect(parseCaptionFile('\uFEFF' + file.replaceAll('\n', '\r\n'), format)).toEqual([
      { ...cues[0], id: expect.any(String) },
    ]);
  }
);
it('rejects malformed, reversed or empty input without dropping cues', () => {
  for (const block of [
    'bad',
    '00:00:01,000 --> 00:00:00,900\nVoz',
    '00:00:00,000 --> 00:00:01,000\n   ',
  ])
    expect(() => parseCaptionFile('1\n' + block, 'srt')).toThrow();
  expect(() => parseCaptionFile('1\n00:00:00.000 --> 00:00:01.000\nHola', 'vtt')).toThrow();
});
it('rejects a missing cue or header separator rather than dropping a caption', () => {
  const block = '00:01.100 --> 00:02.456\nUna línea';
  expect(() => parseCaptionFile('WEBVTT\n' + block + '\n\n' + block, 'vtt')).toThrow(/separa/i);
  expect(() => parseCaptionFile('WEBVTT\n\n' + block + '\n' + block, 'vtt')).toThrow(/separa/i);
  expect(parseCaptionFile('WEBVTT\n\nNOTE comentario\n\n' + block, 'vtt')[0]).toMatchObject({
    startMs: 1100,
    endMs: 2456,
    text: 'Una línea',
  });
});

it('decodes WebVTT text escapes once and keeps both cue intervals', () => {
  const text = [
    'WEBVTT',
    '',
    '1',
    '00:00:59.875 --> 00:01:00.125',
    '¿Qué significa &lt;b&gt; &amp;amp; --&gt;?',
    '',
    '2',
    '00:01:00.250 --> 00:01:01.500',
    'Segunda línea',
  ].join('\n');
  expect(parseCaptionFile(text, 'vtt')).toEqual([
    {
      id: expect.any(String),
      startMs: 59875,
      endMs: 60125,
      text: '¿Qué significa <b> &amp; -->?',
      vttSourceText: '¿Qué significa &lt;b&gt; &amp;amp; --&gt;?',
    },
    { id: expect.any(String), startMs: 60250, endMs: 61500, text: 'Segunda línea' },
  ]);
});

it.each(['srt', 'vtt'] as const)('round trips literal escape names in %s', (format) => {
  const cue = { id: 'a', startMs: 59875, endMs: 60125, text: '¿Qué significa &amp; <b>?' };
  expect(parseCaptionFile(serializeCaptionFile([cue], format), format)).toEqual([
    {
      ...cue,
      id: expect.any(String),
      vttSourceText: '¿Qué significa &amp;amp; &lt;b&gt;?',
    },
  ]);
});

it('exports SRT cue text literally in WebVTT without changing its SRT or timing', () => {
  const file = '1\n00:00:59,875 --> 00:01:00,125\n<u>Hola</u> <00:01:00.000>\n';
  const cues = parseCaptionFile(file, 'srt');
  const vtt = serializeCaptionFile(cues, 'vtt');
  expect(vtt).toBe(
    'WEBVTT\n\n1\n00:00:59.875 --> 00:01:00.125\n&lt;u&gt;Hola&lt;/u&gt; &lt;00:01:00.000&gt;\n'
  );
  expect(parseCaptionFile(vtt, 'vtt')[0]).toMatchObject({
    startMs: 59_875,
    endMs: 60_125,
    text: '<u>Hola</u> <00:01:00.000>',
  });
  expect(serializeCaptionFile(cues, 'srt')).toBe(file);
});

it('exports a newly authored cue as literal text after saving and reopening the project', () => {
  const cue = { id: 'new', startMs: 875, endMs: 2125, text: '<b>Hola</b> <00:00:01.000>' };
  const cues = savedCues(editCaptions([], { type: 'add', cue }));
  expect(serializeCaptionFile(cues, 'vtt')).toBe(
    'WEBVTT\n\n1\n00:00:00.875 --> 00:00:02.125\n&lt;b&gt;Hola&lt;/b&gt; &lt;00:00:01.000&gt;\n'
  );
});

it('preserves old saved styling until the author replaces the cue text', () => {
  const old = { id: 'old', startMs: 1000, endMs: 2000, text: '<u>Hola</u>' };
  const saved = savedCues([old]);
  const retimed = editCaptions(saved, {
    type: 'update',
    id: old.id,
    patch: { startMs: 875 },
  });
  expect(serializeCaptionFile(retimed, 'vtt')).toBe(
    'WEBVTT\n\n1\n00:00:00.875 --> 00:00:02.000\n<u>Hola</u>\n'
  );

  const edited = editCaptions(retimed, {
    type: 'update',
    id: old.id,
    patch: { text: '<b>Literal</b>' },
  });
  expect(serializeCaptionFile(savedCues(edited), 'vtt')).toContain(
    '\n&lt;b&gt;Literal&lt;/b&gt;\n'
  );
});

it('preserves legacy styling when splitting or merging cues without a source', () => {
  const cue = { id: 'old', startMs: 0, endMs: 2000, text: '<u>Hola</u> fin' };
  const halves = editCaptions([cue], {
    type: 'split',
    id: cue.id,
    newId: 'right',
    atMs: 1000,
    textIndex: '<u>Hola</u>'.length,
  });
  expect(serializeCaptionFile(halves, 'vtt')).toContain('\n<u>Hola</u>\n');

  const merged = editCaptions(
    [
      { ...cue, text: '<u>Hola', endMs: 1000 },
      { id: 'right', text: 'mundo</u>', startMs: 1000, endMs: 2000 },
    ],
    { type: 'merge', id: cue.id }
  );
  expect(serializeCaptionFile(merged, 'vtt')).toContain('\n<u>Hola mundo</u>\n');
});

it.each([
  ['srt', '1\n00:00:01,000 --> 00:00:02,000\n<u>Hola</u>', '&lt;u&gt;Hola&lt;/u&gt;'],
  ['vtt', 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<u>Hola</u>', '<u>Hola</u>'],
] as const)(
  'keeps the %s cue interpretation after merging it into a plain cue',
  (format, file, text) => {
    const before = { id: 'before', startMs: 0, endMs: 1000, text: 'Dijo:' };
    const merged = editCaptions([before, ...parseCaptionFile(file, format)], {
      type: 'merge',
      id: before.id,
    });
    expect(serializeCaptionFile(merged, 'vtt')).toBe(
      'WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\nDijo: ' + text + '\n'
    );
  }
);

it('preserves italic markup and escaped literal text in an imported WebVTT cue', () => {
  const file = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000\n<i>Hola</i> &lt;b&gt;\n';
  const imported = parseCaptionFile(file, 'vtt');
  expect(imported[0]?.text).toBe('<i>Hola</i> <b>');
  const saved = imported.map((cue) => CaptionCueSchema.parse(JSON.parse(JSON.stringify(cue))));
  expect(serializeCaptionFile(saved, 'vtt')).toBe(file);
});

it.each(['<u>Hola</u>', 'Hola <00:00:01.500>Mundo'])(
  'keeps the historical markup interpretation of source-less saved text %s',
  (text) => {
    // Before source tracking, a literal SRT cue and a styled WebVTT cue saved the same text.
    const cues = savedCues([{ id: 'old', startMs: 1000, endMs: 2000, text }]);
    expect(serializeCaptionFile(cues, 'vtt')).toBe(
      'WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000\n' + text + '\n'
    );
  }
);

it('never reuses a WebVTT source that differs from the saved cue text', () => {
  const edited = {
    id: 'old',
    startMs: 1000,
    endMs: 2000,
    text: '<b>Literal</b>',
    vttSourceText: '<u>Hola</u>',
  };
  expect(serializeCaptionFile([edited], 'vtt')).toContain('\n&lt;b&gt;Literal&lt;/b&gt;\n');
});

it('does not reuse source text that can be parsed as another WebVTT block', () => {
  const cue = {
    id: 'a',
    startMs: 1000,
    endMs: 2000,
    text: 'A --> B',
    vttSourceText: 'A --> B',
  };
  expect(serializeCaptionFile([cue], 'vtt')).toContain('\nA --&gt; B\n');
});

it('keeps inline WebVTT timestamps and escaped timestamp text distinct', () => {
  const header = 'WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\n';
  const text = 'Hola <00:00:01.000>Mundo &lt;00:00:01.500&gt;';
  const imported = parseCaptionFile(header + text + '\n', 'vtt');
  expect(serializeCaptionFile(imported, 'vtt')).toBe(header + text + '\n');
});

it('decodes common WebVTT references and preserves the imported cue payload', () => {
  const file = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000\nA&nbsp;B &lrm;&rlm; &copy;\n';
  const [cue] = parseCaptionFile(file, 'vtt');
  expect(cue?.text).toBe('A\u00a0B \u200e\u200f &copy;');
  expect(serializeCaptionFile([cue!], 'vtt')).toBe(file);
});

it('exports the project clock across scenes, preserving literal WebVTT text, markup and internal timestamps', () => {
  const document = exampleProject();
  const captions = document.scenes[0]!.layers.find((l) => l.type === 'captions')!;
  const cues = parseCaptionFile(
    'WEBVTT\n\n00:00.125 --> 00:00.375\nBjörk &amp; &lt;música&gt; --&gt;\n\n00:00.400 --> 00:00.950\n<i>Café</i> <00:00.620>lunar\n',
    'vtt'
  );
  document.scenes = [
    { id: 'intro', durationMs: 58800, layers: [] },
    { id: 'verse', durationMs: 4200, layers: [{ ...captions, startMs: 950, endMs: 4200, cues }] },
  ];
  const vtt = serializeProjectCaptions(document, 'vtt');
  expect(parseCaptionFile(vtt, 'vtt')).toMatchObject([
    { startMs: 59875, endMs: 60125, text: 'Björk & <música> -->' },
    { startMs: 60150, endMs: 60700, vttSourceText: '<i>Café</i> <00:01:00.370>lunar' },
  ]);
  expect(serializeProjectCaptions(document, 'srt')).toContain(
    '00:00:59,875 --> 00:01:00,125\nBjörk & <música> -->'
  );
});
