import { CaptionCueSchema } from '@workspace/video-project';
import { expect, it } from 'vitest';
import { parseCaptionFile, serializeCaptionFile } from './caption-files';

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
      ...(format === 'vtt' ? { vttSourceText: '¿Qué significa &amp;amp; &lt;b&gt;?' } : {}),
    },
  ]);
});

it('preserves italic markup and escaped literal text in an imported WebVTT cue', () => {
  const file = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000\n<i>Hola</i> &lt;b&gt;\n';
  const imported = parseCaptionFile(file, 'vtt');
  expect(imported[0]?.text).toBe('<i>Hola</i> <b>');
  const saved = imported.map((cue) => CaptionCueSchema.parse(JSON.parse(JSON.stringify(cue))));
  expect(serializeCaptionFile(saved, 'vtt')).toBe(file);
});

it('keeps older styled cues exportable and never reuses an edited cue source', () => {
  const original = { id: 'old', startMs: 1000, endMs: 2000, text: '<u>Hola</u>' };
  expect(serializeCaptionFile([original], 'vtt')).toContain('\n<u>Hola</u>\n');
  const edited = { ...original, text: '<b>Literal</b>', vttSourceText: '<u>Hola</u>' };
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
  expect(
    serializeCaptionFile(
      [{ ...imported[0]!, vttSourceText: undefined, text: 'Hola <00:00:01.000>Mundo' }],
      'vtt'
    )
  ).toContain('<00:00:01.000>');
});

it('decodes common WebVTT references and preserves the imported cue payload', () => {
  const file = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000\nA&nbsp;B &lrm;&rlm; &copy;\n';
  const [cue] = parseCaptionFile(file, 'vtt');
  expect(cue?.text).toBe('A\u00a0B \u200e\u200f &copy;');
  expect(serializeCaptionFile([cue!], 'vtt')).toBe(file);
});
