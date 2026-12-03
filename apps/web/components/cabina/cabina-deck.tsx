'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play, Square } from 'lucide-react';
import type { PreviewHandle } from '@workspace/video-project';
import { StudioProjectPreview } from '@/features/studio-designer/components/studio-project-preview';
import { CabinaSleeve } from './cabina-sleeve';

const marks = Array.from({ length: 54 }, (_, i) => {
  const envelope = 0.15 + 0.8 * Math.sin(i * 0.139 + 0.15) ** 2;
  return Math.round(
    14 +
      85 *
        envelope *
        (0.16 + 0.84 * Math.abs(Math.sin(i * 1.94) * 0.62 + Math.cos(i * 0.52) * 0.38))
  );
});

function clock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

type Props = {
  title: string;
  projectId?: string;
  coverAssetId?: string;
  engine?: string;
  durationMs?: number;
  revision?: string;
  children?: ReactNode;
};

export function CabinaDeck(props: Props) {
  return <Deck key={props.revision ?? props.projectId ?? props.title} {...props} />;
}

function Deck({ title, projectId, coverAssetId, engine, revision, durationMs, children }: Props) {
  const demo = !projectId;
  const duration = durationMs ?? (demo ? 18000 : 0);
  const playable = demo || Boolean(revision && duration);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [ready, setReady] = useState(false);
  const media = useRef<HTMLVideoElement>(null);
  const player = useRef<PreviewHandle | null>(null);
  const subscription = useRef<(() => void) | undefined>(undefined);
  const playOnReady = useRef(false);
  const pendingPosition = useRef(0);

  const attach = useCallback(
    (handle: PreviewHandle | null) => {
      subscription.current?.();
      player.current = handle;
      setReady(Boolean(handle));
      if (!handle) return;
      subscription.current = handle.subscribe((ms) => {
        setPosition(ms);
        if (ms >= duration - 40) setPlaying(false);
      });
      if (pendingPosition.current > 0) handle.seek(pendingPosition.current);
      if (playOnReady.current) {
        playOnReady.current = false;
        handle.play();
        setPlaying(true);
      }
    },
    [duration]
  );
  useEffect(() => () => subscription.current?.(), []);

  function toggle() {
    if (!open) {
      playOnReady.current = true;
      setOpen(true);
      return;
    }
    if (demo && media.current) {
      if (playing) media.current.pause();
      else void media.current.play().catch(() => setPlaying(false));
    } else if (player.current) {
      if (playing) player.current.pause();
      else {
        if (position >= duration - 40) player.current.seek(0);
        player.current.play();
      }
      setPlaying(!playing);
    }
  }

  function seek(ms: number) {
    pendingPosition.current = ms;
    setPosition(ms);
    if (demo && media.current) media.current.currentTime = ms / 1000;
    else player.current?.seek(ms);
  }

  function close() {
    playOnReady.current = false;
    pendingPosition.current = 0;
    setOpen(false);
    setPlaying(false);
    setPosition(0);
    setReady(false);
  }

  return (
    <div className="cb-deck">
      <div className="cb-deck-label">
        <strong>{demo ? 'Película de muestra' : 'Reproductor del proyecto'}</strong>
        <i aria-hidden="true" />
      </div>
      {children ?? (
        <>
          {open ? (
            <div className="cb-deck-screen">
              {demo ? (
                <video
                  ref={media}
                  src="/cabina/ruido-lunar.mp4"
                  playsInline
                  autoPlay
                  muted
                  aria-label="Ruido lunar, archivo de muestra de la NASA"
                  onLoadedMetadata={(event) => {
                    setReady(true);
                    event.currentTarget.currentTime = pendingPosition.current / 1000;
                  }}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime * 1000)}
                />
              ) : (
                projectId &&
                revision && (
                  <StudioProjectPreview
                    projectId={projectId}
                    revision={revision}
                    savedSnapshot
                    onReady={attach}
                  />
                )
              )}
            </div>
          ) : (
            <CabinaSleeve
              title={title}
              identity={projectId}
              coverAssetId={coverAssetId}
              priority
              caption={demo ? 'Cortometraje de archivo' : (engine || 'Estudio') + ' / Composición'}
              credit={
                (coverAssetId ? 'Imagen del proyecto' : 'Archivo de imagen / NASA') +
                (duration ? '　' + clock(duration) : '')
              }
            />
          )}
          <div className="cb-transport">
            <button
              type="button"
              className="cb-transport-key"
              disabled={!playable || (open && !ready)}
              onClick={toggle}
              aria-label={playing ? 'Pausar reproducción' : 'Reproducir ' + title}
            >
              {playing ? (
                <Pause size={16} fill="currentColor" />
              ) : (
                <Play size={15} fill="currentColor" />
              )}
            </button>
            <div className="cb-wave">
              <span aria-hidden="true">
                {marks.map((height, i) => (
                  <i
                    key={i}
                    style={{ height: height + '%' }}
                    data-past={i < (position / (duration || 1)) * marks.length || undefined}
                  />
                ))}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={1}
                value={Math.min(position, duration)}
                disabled={!playable}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label="Posición de reproducción"
                aria-valuetext={clock(position) + ' de ' + clock(duration)}
              />
            </div>
            <div className="cb-clock">
              <b>{clock(position)}</b>
              <span>/ {clock(duration)}</span>
            </div>
          </div>
          {open && (
            <button type="button" className="cb-quiet cb-close-player" onClick={close}>
              <Square size={12} /> Volver a la portada
            </button>
          )}
          {!playable && (
            <p className="cb-deck-note">
              La reproducción estará disponible cuando añadas una escena.
            </p>
          )}
        </>
      )}
    </div>
  );
}
