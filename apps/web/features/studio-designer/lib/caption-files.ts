import type { CaptionCue, ProjectDraft } from '@workspace/video-project';
import { decodeWebVttText, escapeWebVttText } from '@/lib/webvtt-text';
import { checkCue, withLiteralWebVttText } from './caption-editing';

type Format = 'srt' | 'vtt';
const webVttTag = /<\/?(?:b|i|u|ruby|rt|c|v|lang)(?=[.\t >])[^<>\r\n]*>/u;
const legacyWebVttClosingTag = /<\/(?:b|i|u|ruby|rt|c|v|lang)>/u;
const webVttInlineTimestamp = /<(?:\d{2,}:)?[0-5]\d:[0-5]\d\.\d{3}>/u;
const webVttReference = /&(?:[a-z][a-z0-9]*|#(?:[0-9]+|x[0-9a-f]+));/iu;

function canReuseWebVttText(text: string): boolean {
  return !text.includes('-->') && !/\r|\n[ \t]*\n/u.test(text);
}

function serializeWebVttText(cue: CaptionCue): string {
  const source = cue.vttSourceText;
  if (source !== undefined) {
    if (canReuseWebVttText(source) && decodeWebVttText(source) === cue.text) return source;
  } else if (
    (legacyWebVttClosingTag.test(cue.text) || webVttInlineTimestamp.test(cue.text)) &&
    canReuseWebVttText(cue.text)
  ) {
    // Old saves did not distinguish WebVTT markup from literal editor or SRT text.
    // Keep their historical formatting until an import or text edit records the source.
    return cue.text;
  }
  return escapeWebVttText(cue.text);
}

function timestamp(value: string, format: Format) {
  const match = (
    format === 'srt'
      ? /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/
      : /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/
  ).exec(value);
  if (!match) throw new RangeError('Marca de tiempo inválida: ' + value);
  return (
    ((Number(match[1] ?? 0) * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000 +
    Number(match[4])
  );
}
export function parseCaptionFile(text: string, format: Format): CaptionCue[] {
  const blocks = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n[ \t]*\n+/);
  if (format === 'vtt') {
    const header = blocks.shift() ?? '';
    if (header.includes('-->'))
      throw new RangeError('Separa la cabecera WEBVTT y los subtítulos con una línea en blanco.');
    if (!/^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(header))
      throw new RangeError('Falta la cabecera WEBVTT.');
  }
  const cues: CaptionCue[] = [];
  for (const block of blocks) {
    if (format === 'vtt' && /^(?:NOTE(?:[ \t\n]|$)|STYLE\n|REGION\n)/.test(block)) continue;
    const lines = block.split('\n');
    if (!lines[0]?.includes('-->')) lines.shift();
    const times = /^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+.*)?$/.exec(lines.shift() ?? '');
    if (!times)
      throw new RangeError('Intervalo inválido en el subtítulo ' + (cues.length + 1) + '.');
    if (lines.some((line) => /^\S+\s+-->\s+\S+/.test(line)))
      throw new RangeError('Separa cada subtítulo con una línea en blanco.');
    const cueText = lines.join('\n');
    const importedText = format === 'vtt' ? decodeWebVttText(cueText) : cueText;
    const cue: CaptionCue = {
      id: crypto.randomUUID(),
      startMs: timestamp(times[1]!, format),
      endMs: timestamp(times[2]!, format),
      text: importedText,
      ...(format === 'vtt' &&
      (webVttTag.test(cueText) ||
        webVttInlineTimestamp.test(cueText) ||
        webVttReference.test(cueText))
        ? { vttSourceText: cueText }
        : {}),
    };
    checkCue(cue);
    cues.push(format === 'srt' ? withLiteralWebVttText(cue) : cue);
  }
  if (!cues.length) throw new RangeError('El archivo debe contener al menos un subtítulo.');
  return cues;
}
function formatTime(ms: number, format: Format) {
  const parts = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
  return (
    parts.map((n) => String(n).padStart(2, '0')).join(':') +
    (format === 'srt' ? ',' : '.') +
    String(ms % 1000).padStart(3, '0')
  );
}
export function serializeCaptionFile(cues: CaptionCue[], format: Format): string {
  const blocks = cues.map((cue, i) => {
    checkCue(cue);
    if (/\n[ \t]*\n/.test(cue.text))
      throw new RangeError('Quita las líneas en blanco dentro del subtítulo para exportarlo.');
    return [
      String(i + 1),
      formatTime(cue.startMs, format) + ' --> ' + formatTime(cue.endMs, format),
      format === 'vtt' ? serializeWebVttText(cue) : cue.text,
    ].join('\n');
  });
  return (format === 'vtt' ? 'WEBVTT\n\n' : '') + blocks.join('\n\n') + '\n';
}
export function serializeProjectCaptions(document: ProjectDraft, format: Format) {
  const cues: CaptionCue[] = [];
  let sceneStart = 0;
  for (const scene of document.scenes) {
    for (const layer of scene.layers) {
      if (layer.type !== 'captions' || !layer.visible) continue;
      const offset = sceneStart + layer.startMs;
      for (const cue of layer.cues) {
        if (layer.startMs + cue.endMs > Math.min(scene.durationMs, layer.endMs))
          throw new RangeError('Ajusta los subtítulos que terminan fuera de su capa o escena.');
        const timed = { ...cue, startMs: offset + cue.startMs, endMs: offset + cue.endMs };
        if (format === 'vtt' && offset) {
          // Timestamp tags use the WebVTT file clock. Escaped literal brackets remain text.
          const source = serializeWebVttText(cue).replace(
            /<((?:\d{2,}:)?[0-5]\d:[0-5]\d\.\d{3})>/gu,
            (_, value: string) => '<' + formatTime(offset + timestamp(value, 'vtt'), 'vtt') + '>'
          );
          timed.vttSourceText = source;
          timed.text = decodeWebVttText(source);
        }
        cues.push(timed);
      }
    }
    sceneStart += scene.durationMs;
  }
  if (!cues.length) throw new RangeError('Añade una capa visible con subtítulos al proyecto.');
  return serializeCaptionFile(
    cues.sort((a, b) => a.startMs - b.startMs),
    format
  );
}
export async function readCaptionFile(file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension !== 'srt' && extension !== 'vtt')
    throw new RangeError('Selecciona un archivo SRT o VTT.');
  return parseCaptionFile(await file.text(), extension);
}
