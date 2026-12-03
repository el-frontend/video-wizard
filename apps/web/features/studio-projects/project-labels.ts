import type { EngineId } from '@workspace/video-project';

export const engineName = { remotion: 'Remotion', hyperframes: 'HyperFrames' } satisfies Record<
  EngineId,
  string
>;

export function timeLabel(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return (
    Math.floor(seconds / 60) +
    ':' +
    String(seconds % 60).padStart(2, '0') +
    ',' +
    String(Math.floor((ms % 1000) / 100))
  );
}

export function canvasLabel({ width, height }: { width: number; height: number }) {
  const units = Math.min(width, height);
  for (const [w, h] of [
    [16, 9],
    [9, 16],
    [1, 1],
    [4, 5],
    [4, 3],
  ] as const) {
    if (units > 0 && width * h === height * w) return w + ':' + h;
  }
  return width + ' × ' + height;
}
