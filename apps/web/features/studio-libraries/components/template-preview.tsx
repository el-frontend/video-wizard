'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { sceneFrames } from '@workspace/render-contract';
import {
  projectDurationMs,
  type EntryOf,
  type PreviewHandle,
  type TemplateOptions,
  type TemplatePreviewDraft,
  type TemplateStructure,
} from '@workspace/video-project';
import { StudioProjectPreview } from '@/features/studio-designer/components/studio-project-preview';
import { canvasLabel, engineName, timeLabel } from '@/features/studio-projects/project-labels';

type Source =
  | { entry: EntryOf<'template'>; options?: TemplateOptions; draft?: never }
  | { draft: TemplatePreviewDraft; entry?: never; options?: never };

function sceneSamples(structure: TemplateStructure) {
  const fps = structure.canvas.fps;
  return sceneFrames(structure).map(({ from, durationInFrames, originMs }, index) => {
    const scene = structure.scenes[index]!;
    const visual = scene.layers.find((layer) => layer.visible && layer.type !== 'audio');
    let start = visual?.startMs ?? 0;
    let end = visual?.endMs ?? scene.durationMs;
    if (visual?.type === 'captions' && visual.cues[0]) {
      end = Math.min(end, start + visual.cues[0].endMs);
      start += visual.cues[0].startMs;
    }
    const middle = Math.floor(((originMs + (start + end) / 2) * fps) / 1000);
    const frame = Math.max(from, Math.min(from + durationInFrames - 1, middle));
    // The transport floors an integer millisecond seek to its display frame.
    return { id: scene.id, from, durationInFrames, timeMs: Math.ceil((frame * 1000) / fps) };
  });
}

export function TemplatePreview({
  entry,
  options,
  draft,
  compact = false,
}: Source & { compact?: boolean }) {
  const structure = draft?.structure ?? entry?.structure;
  const engine = draft?.engine ?? entry!.engine;
  const stage = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!compact || !stage.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      const task = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(task);
    }
    const observer = new IntersectionObserver(([item]) => setVisible(!!item?.isIntersecting), {
      rootMargin: '100px',
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [compact]);
  const samples = useMemo(() => (structure ? sceneSamples(structure) : []), [structure]);
  const requested = useRef<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [player, setPlayer] = useState<PreviewHandle | null>(null);
  const stop = useRef<() => void>(undefined);
  const attach = useCallback(
    (handle: PreviewHandle | null) => {
      stop.current?.();
      setPlayer(handle);
      if (!handle || !structure) return;
      const row =
        samples.find((s) => s.id === requested.current && s.durationInFrames) ??
        samples.find((s) => s.durationInFrames);
      if (row) handle.seek(row.timeMs);
      if (!compact) {
        stop.current = handle.subscribe((ms) => {
          const frame = Math.round((ms * structure.canvas.fps) / 1000);
          const scene = samples.find((s) => frame >= s.from && frame < s.from + s.durationInFrames);
          if (scene) {
            requested.current = scene.id;
            setSelected(scene.id);
          }
        });
      }
    },
    [samples, structure, compact]
  );
  useEffect(() => () => stop.current?.(), []);
  if (!structure)
    return <div className="cb-template-empty">Esta versión no tiene escenas para mostrar.</div>;

  const active =
    samples.find((s) => s.id === selected && s.durationInFrames) ??
    samples.find((s) => s.durationInFrames);
  const duration = projectDurationMs(structure);
  const url = draft
    ? '/api/studio/templates/preview'
    : '/api/studio/libraries/template/' +
      encodeURIComponent(entry!.id) +
      '/' +
      entry!.version +
      '/preview';
  return (
    <div
      className={compact ? 'cb-template-poster' : 'cb-template-monitor'}
      role={compact ? undefined : 'region'}
      aria-label={compact ? undefined : 'Vista previa de la plantilla'}
      aria-hidden={compact || undefined}
    >
      <div className="cb-template-stage" ref={stage}>
        <div
          className="cb-template-frame"
          inert={compact || undefined}
          style={
            {
              '--template-ratio': structure.canvas.width / structure.canvas.height,
            } as CSSProperties
          }
        >
          {(!compact || visible) && (
            <StudioProjectPreview
              projectId={entry?.id ?? 'draft'}
              revision={String(entry?.version ?? 'draft')}
              libraryPreviewUrl={url}
              libraryTemplate={draft ?? options}
              frameMode={compact ? 'poster' : 'monitor'}
              onReady={attach}
            />
          )}
        </div>
      </div>
      {!compact && (
        <div className="cb-template-controls">
          <div className="cb-template-meta">
            <strong>Vista previa</strong>
            <span>
              {engineName[engine]} · {canvasLabel(structure.canvas)} · {timeLabel(duration)}
            </span>
          </div>
          {samples.length > 1 && (
            <div className="cb-switch-bank" role="group" aria-label="Escena de la vista previa">
              {samples.map((scene, index) => (
                <button
                  key={scene.id}
                  type="button"
                  aria-pressed={scene.id === active?.id}
                  disabled={!scene.durationInFrames}
                  onClick={() => {
                    requested.current = scene.id;
                    setSelected(scene.id);
                    player?.pause();
                    player?.seek(scene.timeMs);
                  }}
                >
                  Escena {index + 1}
                </button>
              ))}
            </div>
          )}
          <div className="cb-template-transport">
            <button
              type="button"
              className="edit-button"
              disabled={!player}
              onClick={() => {
                if (
                  player &&
                  player.getTimeMs() >= duration - Math.ceil(1000 / structure.canvas.fps)
                )
                  player.seek(0);
                player?.play();
              }}
            >
              <Play size={14} /> Reproducir
            </button>
            <button
              type="button"
              className="edit-button"
              disabled={!player}
              onClick={() => player?.pause()}
            >
              <Pause size={14} /> Pausar
            </button>
            <button
              type="button"
              className="edit-button cb-icon-key"
              disabled={!player}
              aria-label="Volver al inicio"
              onClick={() => {
                player?.pause();
                player?.seek(0);
              }}
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
