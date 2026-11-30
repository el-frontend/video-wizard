import { expect, it } from 'vitest';

import { subtitlesToSrt, subtitlesToVtt } from './subtitle-export';

const subtitles = [
  { start: 59.875, end: 60.125, text: '¿Qué significa <b> &amp; -->?' },
  { start: 60.25, end: 61.5, text: 'Segunda línea' },
];

it('preserves literal caption text and minute-boundary timing in WebVTT', () => {
  expect(subtitlesToVtt(subtitles)).toBe(
    'WEBVTT\n\n1\n00:00:59.875 --> 00:01:00.125\n' +
      '¿Qué significa &lt;b&gt; &amp;amp; --&gt;?\n\n' +
      '2\n00:01:00.250 --> 00:01:01.500\nSegunda línea'
  );
});

it('preserves the existing SubRip output for the same captions', () => {
  expect(subtitlesToSrt(subtitles)).toBe(
    '1\n00:00:59,875 --> 00:01:00,125\n¿Qué significa <b> &amp; -->?\n\n' +
      '2\n00:01:00,250 --> 00:01:01,500\nSegunda línea'
  );
});
