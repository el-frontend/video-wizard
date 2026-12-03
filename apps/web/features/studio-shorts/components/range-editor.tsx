'use client';

import { useEffect, useImperativeHandle, useState, type Ref } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import type { CaptionCue, EngineId } from '@workspace/video-project';
import { LibraryPreview } from '@/features/studio-libraries/components/library-preview';
import { keyOf, pin, useLibrary } from '@/features/studio-libraries/hooks/use-library';
import {
  ASPECT_RATIO_OPTIONS,
  getDimensions,
  type AspectRatio,
} from '@/features/video/lib/aspect-ratios';
import { engineName } from '@/features/studio-projects/project-labels';
import { ShortAssistant } from './short-assistant';
import { readRangeSettings, writeDraft, type ShortsHandoff } from '../lib/batch-draft';
import { fitsShort } from '../lib/template';
import type { useShorts } from '../hooks/use-shorts';
import { shortClock } from '../lib/short-clock';

type RangeRow = { id: string; start: string; end: string };
export type RangeMarks = { setRange: (startMs: number, endMs: number) => void };
const seconds = (ms: number) => String(ms / 1000);
const row = (startMs: number, endMs: number): RangeRow => ({
  id: crypto.randomUUID(),
  start: String(startMs),
  end: String(endMs),
});

export function RangeEditor({
  ref,
  sourceId,
  captions,
  duration,
  position,
  create,
  busy,
  storageKey,
  suggestions,
}: {
  ref?: Ref<RangeMarks>;
  sourceId?: string;
  captions?: CaptionCue[];
  duration: number;
  position: () => number;
  create: ReturnType<typeof useShorts>['create'];
  busy: boolean;
  storageKey?: string;
  suggestions?: ShortsHandoff['ranges'];
}) {
  const [saved] = useState(() =>
    storageKey && !suggestions && typeof window !== 'undefined'
      ? readRangeSettings(storageKey)
      : undefined
  );
  const [rows, setRows] = useState<RangeRow[]>(() =>
    suggestions ? suggestions.map((r) => ({ ...r, id: crypto.randomUUID() })) : (saved?.rows ?? [])
  );
  const [marks, setMarks] = useState(
    saved?.marksSeconds ?? { start: '0', end: seconds(Math.min(6000, duration)) }
  );
  const [editing, setEditing] = useState('');
  const [engine, setEngine] = useState<EngineId>(saved?.engine ?? 'remotion');
  const [ratio, setRatio] = useState<AspectRatio>(saved?.ratio ?? '9:16');
  const [fit, setFit] = useState<'cover' | 'contain'>(saved?.fit ?? 'cover');
  const [template, setTemplate] = useState(saved?.template ?? '');
  const [storageFailed, setStorageFailed] = useState(false);
  useEffect(() => {
    if (!storageKey) return;
    const failed = !writeDraft(localStorage, storageKey, {
      rows,
      marksSeconds: marks,
      engine,
      ratio,
      fit,
      template,
    });
    const feedback = window.setTimeout(() => setStorageFailed(failed), 0);
    return () => window.clearTimeout(feedback);
  }, [storageKey, rows, marks, engine, ratio, fit, template]);
  useImperativeHandle(
    ref,
    () => ({
      setRange(startMs, endMs) {
        setMarks({ start: seconds(startMs), end: seconds(endMs) });
        setEditing('');
      },
    }),
    []
  );
  const canvas = { ...getDimensions(ratio), fps: 30 };
  const library = useLibrary('template', engine);
  const available = library.entries.filter(
    (e) =>
      e.kind === 'template' &&
      e.structure &&
      !Object.values(e.manifest.props).some((p) => p.required) &&
      fitsShort(
        e.structure,
        canvas,
        rows.map((r) => Number(r.end) - Number(r.start))
      )
  );
  const selected = available.find((t) => keyOf(t) === template);
  const startMs = Math.round(Number(marks.start) * 1000);
  const endMs = Math.round(Number(marks.end) * 1000);
  const pct = (value: number) => Math.max(0, Math.min(100, (value / duration) * 100));
  const valid =
    !!marks.start &&
    !!marks.end &&
    Number.isSafeInteger(startMs) &&
    Number.isSafeInteger(endMs) &&
    startMs >= 0 &&
    endMs > startMs &&
    endMs <= duration;

  return (
    <aside className="cb-pane cb-collection-stack cb-short-range">
      <h2>Marcar fragmento</h2>
      <form
        className="cb-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid || busy) return;
          const next = row(startMs, endMs);
          setRows((prev) =>
            editing
              ? prev.map((r) => (r.id === editing ? { ...next, id: editing } : r))
              : [...prev, next]
          );
          setTemplate('');
          setEditing('');
        }}
      >
        <fieldset disabled={busy}>
          <div className="cb-trim" aria-hidden="true">
            <i
              style={{
                left: pct(startMs) + '%',
                width: Math.max(0, pct(endMs) - pct(startMs)) + '%',
              }}
            />
          </div>
          <div className="cb-inline-fields">
            {(['start', 'end'] as const).map((field) => (
              <div key={field}>
                <label>
                  {field === 'start' ? 'Entrada (s)' : 'Salida (s)'}
                  <input
                    type="number"
                    name={field}
                    step="0.001"
                    required
                    min={field === 'start' ? 0 : (startMs + 1) / 1000}
                    max={field === 'start' ? (duration - 1) / 1000 : duration / 1000}
                    value={marks[field]}
                    onChange={(e) => setMarks({ ...marks, [field]: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="cb-marker"
                  onClick={() => setMarks({ ...marks, [field]: seconds(position()) })}
                >
                  Marcar {field === 'start' ? 'entrada' : 'salida'}
                </button>
              </div>
            ))}
          </div>
          <button className="studio-primary" type="submit">
            {editing ? 'Actualizar fragmento' : 'Añadir a la selección'}
          </button>
          {editing && (
            <button type="button" className="cb-inline-link" onClick={() => setEditing('')}>
              Cancelar edición
            </button>
          )}
        </fieldset>
      </form>
      <h3 className="cb-section-rule">Selección ({rows.length})</h3>
      {rows.length ? (
        <ol className="cb-range-list">
          {rows.map((r, i) => (
            <li key={r.id}>
              <div>
                <strong>Fragmento {i + 1}</strong>
                <small>
                  {shortClock(Number(r.start))} – {shortClock(Number(r.end))}
                </small>
              </div>
              <button
                type="button"
                className="cb-icon-key"
                aria-label={'Editar fragmento ' + (i + 1)}
                disabled={busy}
                onClick={() => {
                  setEditing(r.id);
                  setMarks({ start: seconds(Number(r.start)), end: seconds(Number(r.end)) });
                }}
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="cb-icon-key"
                aria-label={'Quitar fragmento ' + (i + 1)}
                disabled={busy}
                onClick={() => {
                  setRows((prev) => prev.filter((item) => item.id !== r.id));
                  if (editing === r.id) setEditing('');
                  setTemplate('');
                }}
              >
                <X size={17} />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="cb-fine">La selección aparecerá aquí antes de crear los shorts.</p>
      )}
      {sourceId && (
        <ShortAssistant
          source={{ id: sourceId, durationMs: duration, captions }}
          onRanges={(ranges) => {
            setRows(ranges.map((r) => row(r.startMs, r.endMs)));
            setEditing('');
            setTemplate('');
          }}
        />
      )}
      {rows.length > 0 && (
        <form
          className="cb-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy)
              void create(
                rows.map((r) => ({
                  startMs: Number(r.start),
                  endMs: Number(r.end),
                  crop: { fit, focalPoint: { x: 0.5, y: 0.5 } },
                })),
                engine,
                canvas,
                selected ? pin(selected) : undefined
              );
          }}
        >
          <fieldset disabled={busy}>
            <details className="cb-short-options">
              <summary>
                Diseño · {ratio} · {engineName[engine]}
              </summary>
              <div className="cb-form">
                <div className="cb-inline-fields">
                  <label>
                    Motor
                    <select
                      value={engine}
                      onChange={(e) => {
                        setEngine(e.target.value as EngineId);
                        setTemplate('');
                      }}
                    >
                      <option value="remotion">Remotion</option>
                      <option value="hyperframes">HyperFrames</option>
                    </select>
                  </label>
                  <label>
                    Formato
                    <select
                      value={ratio}
                      onChange={(e) => {
                        setRatio(e.target.value as AspectRatio);
                        setTemplate('');
                      }}
                    >
                      {ASPECT_RATIO_OPTIONS.map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Encuadre
                  <select
                    value={fit}
                    onChange={(e) => setFit(e.target.value === 'cover' ? 'cover' : 'contain')}
                  >
                    <option value="cover">Cubrir el lienzo</option>
                    <option value="contain">Mostrar vídeo completo</option>
                  </select>
                </label>
                <label>
                  Plantilla
                  <select
                    value={selected ? template : ''}
                    onChange={(e) => setTemplate(e.target.value)}
                  >
                    <option value="">Sin plantilla</option>
                    {available.map((t) => (
                      <option key={keyOf(t)} value={keyOf(t)}>
                        {t.name} · v{t.version}
                      </option>
                    ))}
                  </select>
                </label>
                {selected?.kind === 'template' && (
                  <LibraryPreview key={keyOf(selected)} entry={selected} />
                )}
                {library.error && <p role="alert">{library.error}</p>}
              </div>
            </details>
            <button className="studio-primary">
              <Plus size={16} /> Crear {rows.length === 1 ? 'proyecto' : rows.length + ' proyectos'}
            </button>
          </fieldset>
        </form>
      )}
      {storageFailed && (
        <p role="status">No se pudieron guardar los fragmentos en este navegador.</p>
      )}
    </aside>
  );
}
