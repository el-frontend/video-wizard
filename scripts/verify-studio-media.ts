import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
type Expected = { durationMs: number; width: number; height: number; hasAudio: boolean };
type Stream = {
  codec_type: string;
  width?: number;
  height?: number;
  time_base: string;
  duration?: string;
};
type Diagnostic = { code: string; message: string };

export async function verifyMedia({
  path,
  expected,
  fps,
}: {
  path: string;
  expected: Expected;
  fps: number;
}) {
  const diagnostics: Diagnostic[] = [];
  const fail = (code: string, message: string) => diagnostics.push({ code, message });
  if (
    ![expected.width, expected.height, expected.durationMs].every(
      (v) => Number.isSafeInteger(v) && v > 0
    ) ||
    !Number.isFinite(fps) ||
    fps <= 0 ||
    typeof expected.hasAudio !== 'boolean'
  ) {
    fail('expected', 'Indica duración, dimensiones, fps y presencia de audio válidos.');
    return { ok: false, diagnostics };
  }
  const file = resolve(path);
  try {
    const { stdout } = await run('ffprobe', [
      '-v',
      'error',
      '-show_format',
      '-show_streams',
      '-of',
      'json',
      file,
    ]);
    const { streams, format } = JSON.parse(stdout) as {
      streams: Stream[];
      format: { duration: string; format_name: string; tags?: { major_brand?: string } };
    };
    // ffprobe uses the same demuxer name for QuickTime, 3GP and ISO MP4.
    const brand = format.tags?.major_brand?.trim();
    if (!format.format_name.split(',').includes('mp4') || !brand || /^(qt$|3g[2p])/i.test(brand))
      fail('container', 'El contenedor debe ser MP4.');
    const video = streams.find((s) => s.codec_type === 'video');
    if (!video || video.width !== expected.width || video.height !== expected.height)
      fail('dimensions', 'Las dimensiones del video difieren de las esperadas.');
    if (streams.some((s) => s.codec_type === 'audio') !== expected.hasAudio)
      fail('audio', 'Las pistas de audio difieren de las esperadas.');
    const [n, d] = (video?.time_base ?? '').split('/').map(Number);
    const toleranceMs = 1000 / fps + (1000 * n) / d;
    const durationMs = Number(format.duration) * 1000;
    const videoMs = Number(video?.duration) * 1000;
    if (
      ![durationMs, videoMs, toleranceMs].every(Number.isFinite) ||
      [durationMs, videoMs].some((ms) => Math.abs(ms - expected.durationMs) > toleranceMs)
    )
      fail('duration', 'La duración excede un fotograma más un tick de video.');
    await run(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-xerror',
        '-i',
        file,
        '-map',
        '0:v',
        '-map',
        '0:a?',
        '-f',
        'null',
        '-',
      ],
      { maxBuffer: 65536 }
    );
    return { ok: diagnostics.length === 0, diagnostics, durationMs, videoMs, toleranceMs };
  } catch {
    fail('decode', 'Comprueba ffprobe, FFmpeg y que el archivo completo se pueda decodificar.');
    return { ok: false, diagnostics };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [path, ms, width, height, fps, audio] = process.argv.slice(2);
  if (!path || !['audio', 'silent'].includes(audio)) {
    console.error('Uso: studio:verify-media MP4 duraciónMs ancho alto fps audio|silent');
    process.exitCode = 2;
  } else {
    verifyMedia({
      path,
      expected: {
        durationMs: Number(ms),
        width: Number(width),
        height: Number(height),
        hasAudio: audio === 'audio',
      },
      fps: Number(fps),
    }).then((result) => {
      console.log(JSON.stringify(result));
      process.exitCode = result.ok ? 0 : 1;
    });
  }
}
