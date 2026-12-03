import { useEffect, useState } from 'react';
import {
  LibraryEntrySchema,
  type JsonValue,
  type Layer,
  type ProjectDraft,
} from '@workspace/video-project';
import { projectRequest } from '@/features/studio-projects/project-api';
import type { CommandHandler } from '../lib/editor-commands';

function object(value: JsonValue | undefined): Record<string, JsonValue> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
export function TitleInspector({
  document,
  sceneId,
  layer,
  onCommand,
}: {
  document: ProjectDraft;
  sceneId: string;
  layer: Extract<Layer, { type: 'text' }>;
  onCommand: CommandHandler;
}) {
  const [fonts, setFonts] = useState<string[]>([]);
  const style = document.styleRef,
    brand = document.brandSnapshot?.ref;
  useEffect(() => {
    const controller = new AbortController();
    const rows = [
      ...(style ? [{ kind: 'style', ref: style }] : []),
      ...(brand ? [{ kind: 'brand', ref: brand }] : []),
    ];
    void Promise.all(
      rows.map(async ({ kind, ref }) => {
        try {
          const entry = LibraryEntrySchema.parse(
            await projectRequest(
              '/api/studio/libraries/' +
                kind +
                '/' +
                encodeURIComponent(ref.id) +
                '/' +
                ref.version,
              { signal: controller.signal }
            )
          );
          return 'fonts' in entry ? (entry.fonts ?? []).map((f) => f.family) : [];
        } catch {
          return [];
        }
      })
    ).then((groups) => {
      if (!controller.signal.aborted) setFonts([...new Set(groups.flat())]);
    });
    return () => controller.abort();
  }, [style, brand]);
  const overrides = layer.overrides ?? {},
    typography = object(overrides.typography),
    display = object(typography.display),
    colors = object(overrides.colors);
  function updateFont(patch: Record<string, JsonValue>) {
    const next = { ...display, ...patch };
    if (next.fontFamily === '') delete next.fontFamily;
    onCommand({
      type: 'update-layer',
      sceneId,
      layerId: layer.id,
      patch: { overrides: { ...overrides, typography: { ...typography, display: next } } },
    });
  }
  const family = typeof display.fontFamily === 'string' ? display.fontFamily : '';
  return (
    <div className="cb-form-stack">
      <label className="cb-form-label">
        Texto del rótulo
        <textarea
          rows={2}
          value={layer.text}
          onChange={(e) =>
            onCommand({
              type: 'update-layer',
              sceneId,
              layerId: layer.id,
              patch: { text: e.target.value },
            })
          }
        />
      </label>
      <label className="cb-form-label">
        Tipografía
        <select value={family} onChange={(e) => updateFont({ fontFamily: e.target.value })}>
          <option value="">Del proyecto</option>
          {[...new Set(['sans-serif', ...fonts, ...(family ? [family] : [])])].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      <div className="cb-inline-fields">
        <label className="cb-form-label">
          Tinta
          <input
            type="color"
            aria-label="Tinta del rótulo"
            value={
              typeof colors.foreground === 'string' && /^#[a-f0-9]{6}$/i.test(colors.foreground)
                ? colors.foreground
                : '#ffffff'
            }
            onChange={(e) =>
              onCommand({
                type: 'update-layer',
                sceneId,
                layerId: layer.id,
                patch: {
                  overrides: { ...overrides, colors: { ...colors, foreground: e.target.value } },
                },
              })
            }
          />
        </label>
        <label className="cb-form-label">
          Posición horizontal
          <select
            value={
              layer.box.x === 0
                ? 'left'
                : layer.box.x === (document.canvas.width - layer.box.width) / 2
                  ? 'center'
                  : layer.box.x === document.canvas.width - layer.box.width
                    ? 'right'
                    : 'custom'
            }
            onChange={(e) =>
              onCommand({
                type: 'update-layer',
                sceneId,
                layerId: layer.id,
                patch: {
                  box: {
                    ...layer.box,
                    x:
                      (document.canvas.width - layer.box.width) *
                      (e.target.value === 'right' ? 1 : e.target.value === 'center' ? 0.5 : 0),
                  },
                },
              })
            }
          >
            <option value="custom" disabled>
              Personalizada
            </option>
            <option value="left">Izquierda</option>
            <option value="center">Centro</option>
            <option value="right">Derecha</option>
          </select>
        </label>
      </div>
      <label className="cb-form-label">
        Escala del rótulo
        <input
          type="range"
          min="0.1"
          max="100"
          step="0.1"
          value={typeof display.cqw === 'number' ? display.cqw : 6}
          onChange={(e) => updateFont({ cqw: Number(e.target.value) })}
        />
      </label>
    </div>
  );
}
