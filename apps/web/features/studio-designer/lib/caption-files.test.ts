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
    },
    { id: expect.any(String), startMs: 60250, endMs: 61500, text: 'Segunda línea' },
  ]);
});

it.each(['srt', 'vtt'] as const)('round trips literal escape names in %s', (format) => {
  const cue = { id: 'a', startMs: 59875, endMs: 60125, text: '¿Qué significa &amp; <b>?' };
  expect(parseCaptionFile(serializeCaptionFile([cue], format), format)).toEqual([
    { ...cue, id: expect.any(String) },
  ]);
});

it('preserves italic markup and escaped literal text in an imported WebVTT cue', () => {
  const file = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000\n<i>Hola</i> &lt;b&gt;\n';
  const imported = parseCaptionFile(file, 'vtt');
  expect(imported[0]?.text).toBe('<i>Hola</i> <b>');
  expect(serializeCaptionFile(imported, 'vtt')).toBe(file);
});
