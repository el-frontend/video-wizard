'use client';

import { useState } from 'react';
import type { EntryOf, PreviewHandle } from '@workspace/video-project';
import { StudioProjectPreview } from '@/features/studio-designer/components/studio-project-preview';
import { engineName, timeLabel } from '@/features/studio-projects/project-labels';

export function LibraryPreview({ entry }: { entry: EntryOf<'component'> | EntryOf<'template'> }) {
  const [open, setOpen] = useState(false);
  const [handle, setHandle] = useState<PreviewHandle | null>(null);
  const size =
    entry.kind === 'template'
      ? entry.structure?.canvas
      : 'defaultSize' in entry.manifest
        ? entry.manifest.defaultSize
        : undefined;
  const width = size?.width ?? 640;
  const height = size?.height ?? 360;
  const duration =
    entry.kind === 'template'
      ? entry.structure?.scenes.reduce((sum, scene) => sum + scene.durationMs, 0)
      : 'defaultDurationMs' in entry.manifest
        ? entry.manifest.defaultDurationMs
        : 4000;
  const url =
    '/api/studio/libraries/' +
    entry.kind +
    '/' +
    encodeURIComponent(entry.id) +
    '/' +
    entry.version +
    '/preview';
  return (
    <section aria-label={'Vista previa de ' + entry.name} className="space-y-2">
      <p className="text-sm text-muted-foreground">
        {engineName[entry.engine]} · {width} × {height}
        {duration ? ' · ' + timeLabel(duration) : ''}
      </p>
      <button
        type="button"
        className="edit-button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        disabled={entry.kind === 'template' && !entry.structure}
      >
        {open ? 'Cerrar vista previa' : 'Vista previa'}
      </button>
      {entry.kind === 'template' && !entry.structure && (
        <p>Esta versión no tiene una composición para mostrar.</p>
      )}
      {open && (
        <>
          <div
            className="mx-auto w-full bg-black"
            style={{
              aspectRatio: width / height,
              maxWidth: 'min(100%, ' + (420 * width) / height + 'px)',
            }}
          >
            <StudioProjectPreview
              projectId={entry.id}
              revision={String(entry.version)}
              libraryPreviewUrl={url}
              onReady={setHandle}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="edit-button"
              disabled={!handle}
              onClick={() => handle?.play()}
            >
              Reproducir
            </button>
            <button
              type="button"
              className="edit-button"
              disabled={!handle}
              onClick={() => handle?.pause()}
            >
              Pausar
            </button>
            <button
              type="button"
              className="edit-button"
              disabled={!handle}
              onClick={() => handle?.seek(0)}
            >
              Volver al inicio
            </button>
          </div>
        </>
      )}
    </section>
  );
}
