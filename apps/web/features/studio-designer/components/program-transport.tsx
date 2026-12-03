import { Pause, Play } from 'lucide-react';
import type { PreviewHandle } from '@workspace/video-project';
import { timeLabel } from '@/features/studio-projects/project-labels';

const marks = Array.from({ length: 54 }, (_, i) => {
  const envelope = 0.15 + 0.8 * Math.sin(i * 0.139 + 0.15) ** 2;
  return Math.round(
    14 +
      85 *
        envelope *
        (0.16 + 0.84 * Math.abs(Math.sin(i * 1.94) * 0.62 + Math.cos(i * 0.52) * 0.38))
  );
});
export function Waveform({ fraction = 0 }: { fraction?: number }) {
  return (
    <div className="cb-meter-bars" aria-hidden="true">
      {marks.map((height, i) => (
        <i
          key={i}
          className={i / marks.length < fraction ? 'cb-wave-past' : undefined}
          style={{ height: height + '%' }}
        />
      ))}
    </div>
  );
}
export function programClock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
export function ProgramTransport({
  handle,
  durationMs,
  position,
  seek,
  fps,
  playing,
  setActive,
}: {
  handle: PreviewHandle | null;
  durationMs: number;
  position: number;
  seek: (ms: number) => void;
  fps: number;
  playing: boolean;
  setActive: (player: PreviewHandle | null) => void;
}) {
  return (
    <div className="cb-program-transport">
      <button
        type="button"
        aria-label={playing ? 'Pausar' : 'Reproducir'}
        className="cb-transport-key"
        disabled={!handle}
        onClick={() => {
          if (playing) handle?.pause();
          else {
            if (position >= durationMs - Math.ceil(1000 / fps)) seek(0);
            handle?.play();
          }
          setActive(playing ? null : handle);
        }}
      >
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <div className="cb-seek">
        <Waveform fraction={durationMs ? position / durationMs : 0} />
        <input
          type="range"
          min={0}
          max={Math.max(0, durationMs - 1)}
          step={1}
          value={position}
          aria-label="Posición de reproducción"
          aria-valuetext={timeLabel(position)}
          disabled={!handle}
          onChange={(e) => seek(Number(e.target.value))}
        />
      </div>
      <div className="cb-readout">
        <strong>{programClock(position)}</strong>
        <span>/ {programClock(durationMs)}</span>
      </div>
    </div>
  );
}
