'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { ProjectRecord } from '@workspace/video-project';
import { useRef, useState } from 'react';
import { VideoEditorPreview, ExportControls } from '@/components/video-editor';
import { useFullVideoExport } from '../hooks/use-full-video-export';
import { shortsRequest } from '@/features/studio-shorts/lib/api';
import { editedClipCues } from '@/features/studio-shorts/lib/timing';
import { notifyProjectSaved } from '@/features/studio-projects/project-api';
import { workspaceIdentity } from '@/lib/authenticated-fetch';
import type { CaptionTemplate } from '@/remotion/types';
import type { SubtitleSegment } from '@/server/types/video-render';

export function VideoEditorContainer({
  sourceAssetId,
  sourceDurationMs,
  subtitles,
}: {
  sourceAssetId: string;
  sourceDurationMs: number;
  subtitles: SubtitleSegment[];
}) {
  const [template, setTemplate] = useState<CaptionTemplate>('default');
  const duration = sourceDurationMs / 1000;
  const [start, setStart] = useState('0'),
    [end, setEnd] = useState(String(duration));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [project, setProject] = useState('');
  const lock = useRef(false);
  const startMs = Math.round(Number(start) * 1000),
    endMs = Math.round(Number(end) * 1000);
  const valid =
    start !== '' && end !== '' && startMs >= 0 && endMs > startMs && endMs <= sourceDurationMs;
  const fullExport = useFullVideoExport({ sourceAssetId, sourceDurationMs, subtitles, template });
  const source = '/api/studio/assets/' + encodeURIComponent(sourceAssetId);
  async function importRange() {
    if (lock.current || !valid) return;
    lock.current = true;
    setBusy(true);
    setError('');
    const operation = workspaceIdentity();
    try {
      const [created] = await shortsRequest<ProjectRecord[]>(
        {
          action: 'create',
          input: {
            assetId: sourceAssetId,
            ranges: [{ startMs, endMs }],
            sourceCaptions: editedClipCues(subtitles, sourceDurationMs),
            engine: 'remotion',
            canvas: { width: 1080, height: 1920, fps: 30 },
          },
        },
        operation.signal
      );
      operation.signal.throwIfAborted();
      if (!created || created.ownerId !== operation.ownerId)
        throw new Error('No se pudo abrir el recorte.');
      notifyProjectSaved(created.ownerId);
      setProject(created.document.id);
    } catch (cause) {
      if (!operation.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudo crear el proyecto.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="production-split">
      <section className="production-stack">
        <VideoEditorPreview
          videoUrl={source}
          sourceDurationMs={sourceDurationMs}
          subtitles={subtitles}
          initialTemplate={template}
          onTemplateChange={setTemplate}
        />
        <div className="production-between">
          <span className="production-note">Duración del original</span>
          <span className="production-time">
            {duration.toLocaleString('es-ES', { maximumFractionDigits: 3 })} s · {subtitles.length}{' '}
            subtítulos
          </span>
        </div>
        <a className="production-link" href={source}>
          Ver archivo original
          <ArrowUpRight aria-hidden="true" />
        </a>
      </section>
      <aside className="production-pane production-stack">
        <h2>Recorte del trabajo</h2>
        <form
          className="production-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void importRange();
          }}
        >
          <div className="production-trim" aria-hidden="true">
            {valid && (
              <i
                style={{
                  left: (startMs / sourceDurationMs) * 100 + '%',
                  width: ((endMs - startMs) / sourceDurationMs) * 100 + '%',
                }}
              />
            )}
          </div>
          <div className="production-equal">
            <label className="production-field">
              Entrada (s)
              <input
                type="number"
                min="0"
                max={duration}
                step=".001"
                value={start}
                disabled={busy}
                required
                onChange={(event) => {
                  setStart(event.target.value);
                  setProject('');
                }}
              />
            </label>
            <label className="production-field">
              Salida (s)
              <input
                type="number"
                min=".001"
                max={duration}
                step=".001"
                value={end}
                disabled={busy}
                required
                onChange={(event) => {
                  setEnd(event.target.value);
                  setProject('');
                }}
              />
            </label>
          </div>
          {!valid && (
            <p className="production-note">
              La salida debe ser posterior a la entrada y quedar dentro del vídeo.
            </p>
          )}
          {project ? (
            <Link className="production-action" href={'/designer/' + project}>
              Abrir el recorte en el Diseñador
              <ArrowUpRight aria-hidden="true" />
            </Link>
          ) : (
            <button type="submit" disabled={busy || !valid} className="production-action">
              {busy ? 'Creando proyecto…' : 'Crear proyecto con este intervalo'}
            </button>
          )}
          {error && (
            <p className="production-alert" role="alert">
              {error}
            </p>
          )}
        </form>
        <hr />
        <h3>Vídeo completo</h3>
        <ExportControls {...fullExport} />
      </aside>
    </div>
  );
}
