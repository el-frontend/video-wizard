'use client';

import { useEffect, useState, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import {
  applyCommand,
  supportsStudioEngine,
  type AssetDescriptor,
  type EntryOf,
  type ProjectDraft,
  type ProjectRecord,
  type Scene,
  type Layer,
} from '@workspace/video-project';
import { captionLayer, mediaLayer } from '@/features/studio-designer/lib/editor-commands';
import { appearanceCommand } from '@/features/studio-designer/components/appearance-picker';
import { engineName } from '@/features/studio-projects/project-labels';
import { useProjects } from '@/features/studio-projects/hooks/use-projects';
import {
  notifyProjectSaved,
  projectRequest,
  ProjectRequestError,
  projectsUrl,
} from '@/features/studio-projects/project-api';
import { keyOf, pin, useLibrary } from '../hooks/use-library';

type UsableEntry = EntryOf<'component' | 'brand' | 'style'>;
type Material = UsableEntry | AssetDescriptor;
const emptyPage = { items: [], nextCursor: null };

function applyMaterial(document: ProjectDraft, material: Material, sceneId: string): ProjectDraft {
  if ('kind' in material && (material.kind === 'style' || material.kind === 'brand')) {
    return applyCommand(document, appearanceCommand(material));
  }
  let draft = document;
  let scene: Scene | undefined = draft.scenes.find((s) => s.id === sceneId);
  if (!draft.scenes.length) {
    scene = { id: crypto.randomUUID(), durationMs: 4000, layers: [] };
    draft = applyCommand(draft, { type: 'add-scene', scene });
  }
  if (!scene) throw new Error('Selecciona una escena del proyecto.');
  let layer: Layer;
  if (!('kind' in material)) layer = mediaLayer(scene, draft.canvas, material);
  else if ('schemaVersion' in material.manifest) {
    const manifest = material.manifest;
    layer = {
      id: crypto.randomUUID(),
      type: 'component',
      startMs: 0,
      endMs: Math.min(scene.durationMs, manifest.defaultDurationMs),
      endAnchor: 'fixed',
      visible: true,
      zIndex: Math.max(-1, ...scene.layers.map((l) => l.zIndex)) + 1,
      box: { x: 0, y: 0, ...manifest.defaultSize },
      componentRef: pin(material),
      props: structuredClone(manifest.initialProps),
    };
  } else {
    layer = {
      ...captionLayer(scene, draft.canvas),
      endAnchor: 'scene-end',
      templateRef: pin(material),
      box: { x: 0, y: 0, width: draft.canvas.width, height: draft.canvas.height },
      cues: [
        {
          id: crypto.randomUUID(),
          startMs: 0,
          endMs: scene.durationMs,
          text: scene.editorial?.headline || 'Subtítulo',
        },
      ],
    };
  }
  return applyCommand(draft, { type: 'add-layer', sceneId: scene.id, layer });
}

export function UseInProject({ material, ownerId }: { material: Material; ownerId: string }) {
  const list = useProjects(emptyPage, ownerId);
  const [id, setId] = useState('');
  const [record, setRecord] = useState<ProjectRecord>();
  const [sceneId, setSceneId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const flight = useRef<AbortController | null>(null);
  const entry = 'kind' in material ? material : undefined;
  const choices = list.page.items.filter(
    (p) => !p.readOnly && (!entry || supportsStudioEngine(entry, p.engine))
  );
  const current = record?.document.id === id ? record : undefined;
  const verified = useLibrary(entry?.kind ?? 'brand', current?.document.engine, {
    enabled: !!entry && !!current,
  });
  const canUse = !entry || verified.entries.some((e) => keyOf(e) === keyOf(entry));
  const needsScene = !entry || entry.kind === 'component';

  useEffect(() => () => flight.current?.abort(), []);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    projectRequest<ProjectRecord>(projectsUrl + '/' + encodeURIComponent(id), {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted && value.ownerId === ownerId && value.document.id === id) {
          setRecord(value);
          setSceneId(value.document.scenes[0]?.id ?? '');
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'No se pudo cargar el proyecto.');
      });
    return () => controller.abort();
  }, [id, ownerId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || current.importContext?.mode === 'original' || !canUse || flight.current) return;
    const controller = new AbortController();
    flight.current = controller;
    setBusy(true);
    setError('');
    try {
      const draft = applyMaterial(current.document, material, sceneId);
      const next = await projectRequest<ProjectRecord>(projectsUrl + '/' + encodeURIComponent(id), {
        method: 'PUT',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseRevision: current.revision, document: draft }),
      });
      if (!controller.signal.aborted && next.ownerId === ownerId && next.document.id === id) {
        setRecord(next);
        setSaved(true);
        notifyProjectSaved(ownerId);
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        if (
          cause instanceof ProjectRequestError &&
          cause.current &&
          cause.current.ownerId === ownerId &&
          cause.current.document.id === id
        ) {
          const latest = cause.current;
          setRecord(latest);
          setSceneId(
            (previous) =>
              latest.document.scenes.find((s) => s.id === previous)?.id ??
              latest.document.scenes[0]?.id ??
              ''
          );
          setError('El proyecto cambió. Revisa la selección y vuelve a aplicar.');
        } else setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cambio.');
      }
    } finally {
      flight.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <form className="cb-form cb-use-project" onSubmit={submit}>
      <label>
        Proyecto de destino
        <select
          value={id}
          disabled={busy}
          onChange={(e) => {
            setId(e.target.value);
            setRecord(undefined);
            setError('');
            setSaved(false);
          }}
        >
          <option value="">Elige un proyecto</option>
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} · {engineName[p.engine]}
            </option>
          ))}
        </select>
      </label>
      {list.page.nextCursor && (
        <button
          type="button"
          className="cb-inline-link"
          onClick={list.more}
          disabled={list.loadingPage}
        >
          Cargar más proyectos
        </button>
      )}
      {!choices.length && !list.loadingPage && (
        <p className="cb-fine">
          No hay proyectos compatibles en esta página.{' '}
          <Link className="cb-inline-link" href="/projects/new">
            Nuevo proyecto
          </Link>
        </p>
      )}
      {current && needsScene && (
        <label>
          Escena
          <select
            value={sceneId}
            disabled={busy}
            onChange={(e) => {
              setSceneId(e.target.value);
              setSaved(false);
            }}
          >
            {current.document.scenes.length ? (
              current.document.scenes.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1}. {s.editorial?.headline || 'Escena ' + (i + 1)}
                </option>
              ))
            ) : (
              <option value="">Crear primera escena (4 s)</option>
            )}
          </select>
        </label>
      )}
      {current && !canUse && !verified.loading && !verified.error && (
        <p className="cb-fine">
          Esta versión carece de una implementación verificada para el motor del proyecto.
        </p>
      )}
      <button
        type="submit"
        className="studio-primary"
        disabled={
          !current || !canUse || busy || saved || current.importContext?.mode === 'original'
        }
      >
        {busy
          ? 'Guardando…'
          : entry?.kind === 'brand'
            ? 'Aplicar marca al montaje'
            : entry?.kind === 'style'
              ? 'Aplicar al montaje'
              : 'Insertar en la escena'}
      </button>
      {saved && (
        <p role="status">
          Cambio guardado.{' '}
          <Link className="cb-inline-link" href={'/designer/' + encodeURIComponent(id)}>
            Abrir diseñador
          </Link>
        </p>
      )}
      {(error || list.error || verified.error) && (
        <p role="alert">{error || list.error || verified.error}</p>
      )}
    </form>
  );
}
