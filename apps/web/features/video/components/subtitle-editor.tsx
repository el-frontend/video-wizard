'use client';

import { useState } from 'react';
import { editSubtitleText, mergeSubtitleSegments } from '../lib/legacy-timing';
import type { SubtitleSegment } from '../types';
import { SilenceFillerPanel } from './silence-filler-panel';

function formatTime(seconds: number) {
  const ms = Math.round(seconds * 1000);
  return (
    String(Math.floor(ms / 60000)).padStart(2, '0') +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  );
}

function CueTiming({
  cue,
  sourceDurationMs,
  onSave,
}: {
  cue: SubtitleSegment;
  sourceDurationMs?: number;
  onSave: (cue: SubtitleSegment) => void;
}) {
  const [error, setError] = useState('');
  return (
    <form
      className="production-stack"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const start = Number(data.get('start')),
          end = Number(data.get('end'));
        if (
          start < 0 ||
          start >= end ||
          (sourceDurationMs !== undefined && Math.round(end * 1000) > sourceDurationMs)
        ) {
          setError('La salida debe ser posterior a la entrada y quedar dentro del vídeo.');
          return;
        }
        const words = cue.words?.every((word) => word.start >= start && word.end <= end)
          ? cue.words
          : undefined;
        onSave({ ...cue, start, end, words });
        setError('');
      }}
    >
      <div className="production-equal">
        <label className="production-field">
          Entrada (s)
          <input
            name="start"
            type="number"
            min={0}
            max={sourceDurationMs === undefined ? undefined : sourceDurationMs / 1000}
            step=".001"
            defaultValue={cue.start}
            required
          />
        </label>
        <label className="production-field">
          Salida (s)
          <input
            name="end"
            type="number"
            min=".001"
            max={sourceDurationMs === undefined ? undefined : sourceDurationMs / 1000}
            step=".001"
            defaultValue={cue.end}
            required
          />
        </label>
      </div>
      <div>
        <button type="submit" className="production-secondary">
          Guardar tiempos
        </button>
      </div>
      {error && (
        <p className="production-alert" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function SubtitleEditor({
  subtitles,
  onSubtitlesChange,
  sourceDurationMs,
  disabled = false,
}: {
  subtitles: SubtitleSegment[];
  onSubtitlesChange: (subtitles: SubtitleSegment[]) => void;
  sourceDurationMs?: number;
  disabled?: boolean;
}) {
  const [editingIndex, setEditing] = useState<number | null>(null);
  const selected = editingIndex === null ? undefined : subtitles[editingIndex];
  function replace(index: number, cue: SubtitleSegment) {
    onSubtitlesChange(subtitles.map((old, i) => (i === index ? cue : old)));
  }
  function merge(index: number) {
    const next = subtitles[index + 1];
    if (next)
      onSubtitlesChange([
        ...subtitles.slice(0, index),
        mergeSubtitleSegments(subtitles[index]!, next),
        ...subtitles.slice(index + 2),
      ]);
    setEditing(null);
  }
  return (
    <div className="production-stack">
      <div className="production-between">
        <h2>Subtítulos</h2>
        <span className="production-tag">{subtitles.length} segmentos</span>
      </div>
      {!!subtitles.length && (
        <ul className="production-list production-cues">
          {subtitles.map((cue, index) => (
            <li key={index}>
              <button
                type="button"
                aria-pressed={index === editingIndex}
                disabled={disabled}
                onClick={() => setEditing(index)}
              >
                <span className="production-time">
                  {formatTime(cue.start)} → {formatTime(cue.end)}
                </span>
                <strong>{cue.text || 'Subtítulo sin texto'}</strong>
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && editingIndex !== null && (
        <fieldset className="production-pane production-stack" disabled={disabled}>
          <legend className="sr-only">Subtítulo {editingIndex + 1}</legend>
          <h3>Subtítulo {editingIndex + 1}</h3>
          <label className="production-field">
            Texto del subtítulo
            <textarea
              value={selected.text}
              rows={3}
              onChange={(event) =>
                replace(editingIndex, editSubtitleText(selected, event.target.value))
              }
            />
          </label>
          <CueTiming
            key={editingIndex + '/' + selected.start + '/' + selected.end}
            cue={selected}
            sourceDurationMs={sourceDurationMs}
            onSave={(cue) => replace(editingIndex, cue)}
          />
          <div className="production-actions">
            {editingIndex < subtitles.length - 1 && (
              <button
                type="button"
                className="production-secondary"
                onClick={() => merge(editingIndex)}
              >
                Unir con el siguiente
              </button>
            )}
            <button
              type="button"
              className="production-secondary"
              onClick={() => {
                onSubtitlesChange(subtitles.filter((_, i) => i !== editingIndex));
                setEditing(null);
              }}
            >
              Eliminar segmento
            </button>
            <button type="button" className="production-link" onClick={() => setEditing(null)}>
              Cerrar edición
            </button>
          </div>
        </fieldset>
      )}
      {subtitles.length === 0 && (
        <p className="production-empty">La transcripción no contiene segmentos.</p>
      )}
      <details id="limpieza" className="production-detail">
        <summary>Revisar silencios y muletillas</summary>
        {subtitles.length ? (
          <SilenceFillerPanel
            subtitles={subtitles}
            onSubtitlesChange={(next) => {
              onSubtitlesChange(next);
              setEditing(null);
            }}
            disabled={disabled}
            timeScale={1000}
          />
        ) : (
          <p className="production-note">Añade un subtítulo para revisar la pista.</p>
        )}
      </details>
      {sourceDurationMs !== undefined && (
        <button
          type="button"
          className="production-secondary"
          disabled={disabled}
          onClick={() => {
            const duration = sourceDurationMs / 1000;
            const start = Math.min(
              subtitles.reduce((latest, cue) => Math.max(latest, cue.end), 0),
              Math.max(0, duration - 1)
            );
            onSubtitlesChange([
              ...subtitles,
              { start, end: Math.min(duration, start + 2), text: '' },
            ]);
            setEditing(subtitles.length);
          }}
        >
          Añadir subtítulo
        </button>
      )}
    </div>
  );
}
