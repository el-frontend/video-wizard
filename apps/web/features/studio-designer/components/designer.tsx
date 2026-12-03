'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowLeft, ArrowUpRight, Check, Grid2X2, Pencil, Redo2, Undo2 } from 'lucide-react';
import { ProjectNavigation, projectViewUrl, type ProjectView } from './project-navigation';
import { ProgramTransport, programClock } from './program-transport';
import { TitleInspector } from './title-inspector';
import { ProjectDownloads } from './project-downloads';
import { ProjectCoverPicker } from './project-cover-picker';
import { CabinaSleeve } from '@/components/cabina/cabina-sleeve';
import { titleLayer } from '../lib/editor-commands';
import '../cabina-editor.css';
import type { PreviewHandle, ProjectRecord, ProjectCommand } from '@workspace/video-project';
import { sceneStartMs, validateForExport } from '@workspace/video-project';
import { engineName } from '@/features/studio-projects/project-labels';
import { useProjectSession } from '../hooks/use-project-session';
import { guardProjectHistory, studioNavigation } from '../hooks/project-navigation';
import { AppearancePicker } from './appearance-picker';
import { ProjectEditions } from './project-editions';
import { SceneSequence } from './scene-sequence';
import { LayerList } from './layer-list';
import { LayerInspector } from './layer-inspector';
import { CanvasControls } from './canvas-controls';
import { NarrationEditor } from './narration-editor';
import { CaptionEditor } from './caption-editor';
import { AudioInspector } from './audio-inspector';
import { SceneExtension } from './scene-extension';
import { useEditorDependencies } from '../hooks/use-editor-dependencies';
import { ExportPanel } from './export-panel';
import { RevisionHistory } from './revision-history';
import { ConflictPanel } from './conflict-panel';
import { ImportResources } from './import-resources';
import { AssistantPanel } from './assistant-panel';
import { ProposalReview } from './proposal-review';
import { PreviewPanel } from './preview-panel';

const statusLabels = {
  saved: 'Guardado',
  dirty: 'Cambios sin guardar',
  saving: 'Guardando…',
  error: 'Error de guardado',
  conflict: 'Conflicto de revisiones',
  loading: 'Cargando…',
};

function TitleField({ title, onTitle }: { title: string; onTitle: (title: string) => void }) {
  const [invalid, setInvalid] = useState<string | null>(null);
  return (
    <div className="designer-title">
      <label htmlFor="designer-title">Título del proyecto</label>
      <input
        id="designer-title"
        value={invalid ?? title}
        required
        aria-invalid={invalid !== null}
        aria-describedby={invalid !== null ? 'title-error' : undefined}
        onChange={(event) => {
          const value = event.target.value;
          if (!value.trim()) {
            setInvalid(value);
            return;
          }
          setInvalid(null);
          onTitle(value);
        }}
        onBlur={() => setInvalid(null)}
      />
      {invalid !== null && <span id="title-error">Escribe un título para guardar el cambio.</span>}
    </div>
  );
}

export function Designer({
  initial,
  shortsSource,
  view = 'designer',
  revision,
}: {
  initial: ProjectRecord;
  shortsSource?: string;
  view?: ProjectView;
  revision?: string;
}) {
  const session = useProjectSession(initial.document.id, initial);
  const { draft, saved, selection, select, save, undo, redo, hasUnsavedChanges, retainDraft } =
    session;
  const dependencies = useEditorDependencies(draft);
  const timingIssues = useMemo(
    () =>
      draft
        ? validateForExport(draft).filter((d) =>
            ['layer-overflow', 'cue-overflow', 'word-overflow'].includes(d.code)
          )
        : [],
    [draft]
  );
  const projectId = initial.document.id;
  const [catalogGeneration, refreshCatalog] = useState(0);
  const router = useRouter();
  const [tabChoice, setTab] = useState<'Texto' | 'Imagen' | 'Capas' | 'Audio' | 'Escena' | null>(
    null
  );
  const [handle, onReady] = useState<PreviewHandle | null>(null);
  const [playing, setPlaying] = useState<PreviewHandle | null>(null);
  const finalFrameMs = useRef(Infinity);
  useLayoutEffect(() => {
    finalFrameMs.current = draft ? draft.durationMs - Math.ceil(1000 / draft.canvas.fps) : Infinity;
  }, [draft]);
  const selectionRef = useRef(selection);
  const cueSeek = useRef<(typeof selection & { sampleMs?: number; awaitingAck: boolean }) | null>(
    null
  );
  useLayoutEffect(() => {
    selectionRef.current = selection;
  }, [selection]);
  useLayoutEffect(() => {
    if (!handle) return;
    const current = selectionRef.current;
    const pending = cueSeek.current;
    if (
      pending &&
      pending.captionId === current.captionId &&
      pending.layerId === current.layerId &&
      (pending.sampleMs ?? pending.timeMs) === current.timeMs
    ) {
      pending.awaitingAck = true;
      handle.seek(pending.timeMs, 'at-or-after');
    } else {
      cueSeek.current = null;
      handle.seek(current.timeMs);
    }
  }, [handle]);
  const onTimeChange = useCallback(
    (timeMs: number, acknowledgedCueStartMs?: number) => {
      const pending = cueSeek.current;
      if (acknowledgedCueStartMs !== undefined) {
        if (!pending || acknowledgedCueStartMs !== pending.timeMs) return;
        pending.sampleMs = timeMs;
        pending.awaitingAck = false;
      } else if (pending) {
        // Ignore frame notifications queued before the acknowledgement of our cue seek.
        if (pending.awaitingAck) return;
        if (timeMs !== pending.sampleMs) cueSeek.current = null;
      }
      if (timeMs >= finalFrameMs.current) setPlaying(null);
      select({ ...selectionRef.current, timeMs });
    },
    [select]
  );
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        void save().catch(() => {});
      }
      if (
        key === 'z' &&
        !(
          event.target instanceof HTMLElement &&
          event.target.closest('input,textarea,[contenteditable="true"]')
        )
      ) {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [save, undo, redo]);
  useEffect(() => {
    const navigation = studioNavigation();
    async function mayLeave() {
      try {
        await save();
        return true;
      } catch {
        return window.confirm(
          session.recoveryError
            ? 'No se pudo conservar una copia local. ¿Quieres salir con cambios sin guardar?'
            : 'El borrador queda en este navegador. ¿Quieres salir sin guardarlo en el proyecto?'
        );
      }
    }
    const recoveryNotice = 'studio-draft-' + projectId;
    toast.dismiss(recoveryNotice);
    function offerRecovery() {
      toast.warning(
        'El navegador cambió de página. Tu borrador sigue disponible en esta pestaña.',
        {
          id: recoveryNotice,
          duration: 15000,
          action: (
            <Link
              className="font-semibold underline"
              href={'/designer/' + encodeURIComponent(projectId)}
            >
              Reabrir borrador
            </Link>
          ),
        }
      );
    }
    const removeHistoryGuard = navigation
      ? guardProjectHistory(navigation, hasUnsavedChanges, mayLeave, retainDraft, offerRecovery)
      : undefined;
    function followAfterSave(event: MouseEvent) {
      if (
        (!hasUnsavedChanges() && navigation) ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.origin !== location.origin ||
        (link.target && link.target !== '_self') ||
        link.hasAttribute('download')
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      const destination = link.pathname + link.search + link.hash;
      if (!navigation) {
        // A full document navigation lets beforeunload handle a failed save once.
        void save()
          .catch(() => {})
          .then(() => location.assign(destination));
        return;
      }
      void mayLeave().then((allowed) => {
        if (allowed) router.push(destination);
      });
    }
    document.addEventListener('click', followAfterSave, true);
    return () => {
      removeHistoryGuard?.();
      document.removeEventListener('click', followAfterSave, true);
    };
  }, [hasUnsavedChanges, save, router, projectId, retainDraft, session.recoveryError]);
  if (!draft || !saved)
    return (
      <section lang="es" className="studio-workspace">
        <p role="status">Abriendo proyecto…</p>
      </section>
    );
  const canSave = ['dirty', 'error', 'saving'].includes(session.status);
  const scene = draft.scenes.find((item) => item.id === selection.sceneId) ?? draft.scenes[0];
  const tab = tabChoice ?? (scene?.layers.some((l) => l.type === 'text') ? 'Texto' : 'Capas');
  const filtered =
    scene?.layers.filter((l) =>
      tab === 'Texto'
        ? l.type === 'text'
        : tab === 'Imagen'
          ? l.type === 'image' || l.type === 'video'
          : tab === 'Audio'
            ? l.type === 'audio'
            : true
    ) ?? [];
  const layer =
    filtered.find((item) => item.id === selection.layerId) ??
    (tab !== 'Capas' && tab !== 'Escena' ? filtered[0] : undefined);
  function selectAt(
    timeMs: number,
    sceneId: string | null = scene?.id ?? null,
    layerId: string | null = selection.layerId,
    captionId: string | null = null
  ) {
    cueSeek.current = null;
    const next = { sceneId, layerId, captionId, timeMs };
    selectionRef.current = next;
    select(next);
  }
  function seek(
    timeMs: number,
    sceneId: string | null = scene?.id ?? null,
    layerId: string | null = selection.layerId,
    captionId: string | null = layerId === selection.layerId ? selection.captionId : null,
    boundary?: 'at-or-after'
  ) {
    selectAt(timeMs, sceneId, layerId, captionId);
    if (boundary) {
      cueSeek.current = { ...selectionRef.current, awaitingAck: true };
      handle?.seek(timeMs, boundary);
    } else handle?.seek(timeMs);
  }
  function command(action: ProjectCommand) {
    const updated = session.dispatch(action);
    if (!updated || !draft) return;
    if (action.type === 'add-scene') {
      selectAt(sceneStartMs(updated, action.scene.id), action.scene.id, null);
    } else if (action.type === 'add-layer' || action.type === 'remove-layer') {
      selectAt(
        selection.timeMs,
        action.sceneId,
        action.type === 'add-layer' ? action.layer.id : null
      );
    } else if (action.type === 'remove-scene') {
      const index = draft.scenes.findIndex((item) => item.id === action.sceneId);
      const target = updated.scenes[index] ?? updated.scenes[index - 1];
      selectAt(target ? sceneStartMs(updated, target.id) : 0, target?.id ?? null, null);
    } else if (action.type === 'reorder-scene' && scene) {
      const local = Math.max(
        0,
        Math.min(scene.durationMs - 1, selection.timeMs - sceneStartMs(draft, scene.id))
      );
      selectAt(sceneStartMs(updated, scene.id) + local, scene.id, selection.layerId);
    }
  }
  const names: Partial<Record<ProjectView, string>> = {
    designer: 'Diseñador',
    preview: 'Previsualización',
    settings: 'Configuración de proyecto',
    script: 'Guion',
    history: 'Historial de revisiones',
    compare: 'Comparar revisiones',
    export: 'Exportar',
  };
  const isEditing = view === 'designer' || view === 'script' || view === 'settings';
  const url = (to: ProjectView) => projectViewUrl(projectId, to);
  const currentStatus = session.replacingAudio
    ? 'Guardando la toma…'
    : statusLabels[session.status];
  const settings = (
    <div className="cb-form-stack">
      <TitleField title={draft.title} onTitle={(title) => command({ type: 'set-title', title })} />
      <CanvasControls canvas={draft.canvas} onCommand={command} />
      {view === 'settings' && (
        <ProjectCoverPicker
          selected={draft.coverAssetId}
          onChange={(assetId) => command({ type: 'set-cover', assetId })}
        />
      )}
      <AppearancePicker
        catalogGeneration={catalogGeneration}
        document={draft}
        scene={scene}
        layer={layer}
        onCommand={command}
      />
      {view !== 'settings' && <ProjectEditions record={saved} save={session.savedRevision} />}
      {saved.importContext && (
        <ImportResources
          record={saved}
          busy={session.resolving || session.hasUnsavedChanges()}
          repair={(slotId, repair) =>
            void session.resolveDocument('repair', { slotId, repair }).catch(() => {})
          }
        />
      )}
    </div>
  );
  const assistant = (
    <div className="cb-assistant-tools">
      <AssistantPanel
        project={projectId}
        context={{
          title: draft.title,
          scene: scene ? draft.scenes.indexOf(scene) + 1 : undefined,
          layer: layer?.type,
        }}
        selection={selection}
        savedRevision={session.savedRevision}
        master={saved.importContext?.narration?.playback === 'master'}
        onRefresh={session.refresh}
      />
      <ProposalReview
        record={saved}
        disabled={session.resolving || session.hasUnsavedChanges()}
        onApply={(proposalId, baseRevision) =>
          session.resolveDocument('apply-proposal', { proposalId, baseRevision })
        }
        onListed={() => refreshCatalog((n) => n + 1)}
      />
    </div>
  );
  const monitor = (
    <section className="cb-monitor" aria-label="Monitor de programa">
      <header>
        <strong>Monitor de programa</strong>
        <span>
          {draft.canvas.width} × {draft.canvas.height} / {engineName[draft.engine]}
        </span>
      </header>
      <PreviewPanel
        projectId={draft.id}
        revision={saved.revision}
        document={draft}
        onReady={onReady}
        onTimeChange={onTimeChange}
      />
      <ProgramTransport
        durationMs={draft.durationMs}
        position={selection.timeMs}
        seek={(ms) => seek(ms)}
        handle={handle}
        fps={draft.canvas.fps}
        playing={!!handle && playing === handle}
        setActive={setPlaying}
      />
    </section>
  );
  const scenes = (
    <SceneSequence
      scenes={draft.scenes}
      selectedId={scene?.id ?? null}
      onSelect={(id) => {
        setTab(null);
        seek(sceneStartMs(draft, id), id, null);
      }}
      onCommand={command}
      heading={
        view === 'designer' ? (
          <Link className="cb-quiet" href={url('preview')}>
            <ArrowUpRight size={16} />
            Ver a pantalla completa
          </Link>
        ) : undefined
      }
    />
  );
  const capLayers = scene && (
    <LayerList
      key={JSON.stringify([draft.id, scene.id])}
      scene={scene}
      canvas={draft.canvas}
      selectedId={selection.layerId}
      assets={dependencies.assets}
      onSelect={(id) => seek(selection.timeMs, scene.id, id)}
      onCommand={command}
    />
  );
  return (
    <section lang="es" className="studio-workspace cb-editor-workspace">
      <ProjectNavigation project={draft.id} title={draft.title} active={view} />
      <div className="cb-editor-wrap">
        {shortsSource && (
          <Link className="cb-quiet" href={'/shorts?source=' + encodeURIComponent(shortsSource)}>
            <ArrowLeft size={15} />
            Volver a los fragmentos
          </Link>
        )}
        <header className="cb-page-title cb-between">
          <div>
            <h1>{names[view] ?? 'Diseñador'}</h1>
            <p>
              {draft.title} · {engineName[draft.engine]} · Revisión {saved.revision.slice(0, 8)}
            </p>
          </div>
          {isEditing && (
            <div className="cb-editor-actions cb-revision-actions">
              {view === 'script' && <ProjectDownloads document={draft} scriptOnly />}
              {(view === 'designer' || view === 'settings') && (
                <>
                  <button
                    className="edit-button cb-history-key"
                    aria-label="Deshacer"
                    title="Deshacer"
                    type="button"
                    onClick={undo}
                    disabled={session.replacingAudio || !session.canUndo}
                  >
                    <Undo2 size={16} aria-hidden="true" />
                    <span>Deshacer</span>
                  </button>
                  <button
                    className="edit-button cb-history-key"
                    aria-label="Rehacer"
                    title="Rehacer"
                    type="button"
                    onClick={redo}
                    disabled={session.replacingAudio || !session.canRedo}
                  >
                    <Redo2 size={16} aria-hidden="true" />
                    <span>Rehacer</span>
                  </button>
                </>
              )}
              <button
                className="studio-primary"
                type="button"
                aria-label="Guardar"
                disabled={session.replacingAudio || !canSave}
                onClick={() => void save().catch(() => {})}
              >
                <Check size={16} />
                Guardar revisión
              </button>
            </div>
          )}
          {view === 'preview' && (
            <Link className="studio-secondary" href={url('designer')}>
              Volver al diseñador
            </Link>
          )}
        </header>
        {session.conflict && (
          <ConflictPanel
            local={draft}
            remote={session.conflict}
            busy={session.resolving}
            onCopy={() =>
              void session
                .resolveDocument('copy-draft')
                .then((r) => router.push('/designer/' + r.document.id))
                .catch(() => {})
            }
            onReload={() => void session.resolveDocument('reload').catch(() => {})}
          />
        )}
        {session.error && (
          <p role="alert" className="studio-warning">
            {session.error}
          </p>
        )}
        {session.recoveryError && (
          <p role="alert" className="studio-warning">
            {session.recoveryError}
          </p>
        )}
        {session.candidates.length > 0 && (
          <details className="studio-warning" open>
            <summary>Borradores locales disponibles</summary>
            <ul>
              {session.candidates.map((entry) => (
                <li key={entry.stamp} className="flex flex-wrap gap-2 items-center">
                  <span>
                    {entry.draft.title} · {new Date(entry.updatedAt).toLocaleString('es')} ·{' '}
                    {entry.base.revision.slice(0, 8)}
                  </span>
                  <button
                    className="studio-secondary"
                    disabled={session.hasUnsavedChanges() || session.resolving}
                    onClick={() => session.recover(entry)}
                  >
                    Recuperar borrador
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        {timingIssues.length > 0 && (
          <div className="studio-warning" role="status">
            <strong>Exportación bloqueada por intervalos fuera de rango.</strong>
            <ul>
              {timingIssues.map((d, i) => (
                <li key={i}>
                  {d.message} · {d.sceneId} / {d.layerId}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div inert={session.replacingAudio || session.resolving}>
          {view === 'history' || view === 'compare' ? (
            <RevisionHistory
              key={view + (revision ?? '')}
              record={session.conflict ?? saved}
              draft={draft}
              revision={revision}
              compare={view === 'compare'}
              disabled={session.resolving || session.replacingAudio || session.status === 'saving'}
              onRestore={(target) => {
                if (
                  session.hasUnsavedChanges() &&
                  !window.confirm('¿Descartar el borrador abierto y restaurar esta revisión?')
                )
                  return;
                void session.resolveDocument('restore', { targetRevision: target }).catch(() => {});
              }}
            />
          ) : view === 'script' ? (
            <div className="cb-script-grid">
              <section>
                <div className="cb-between">
                  <h2>Hoja de locución</h2>
                  <small>{programClock(draft.durationMs)}</small>
                </div>
                <ol className="cb-cue-list">
                  {draft.scenes.map((s, i) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        aria-pressed={scene?.id === s.id}
                        onClick={() => seek(sceneStartMs(draft, s.id), s.id, null)}
                      >
                        <time>{programClock(sceneStartMs(draft, s.id))}</time>
                        <span>
                          <strong>{s.editorial?.headline || 'Escena ' + (i + 1)}</strong>
                          <small>{s.editorial?.narration || 'Sin narración'}</small>
                        </span>
                        <Pencil size={15} />
                      </button>
                    </li>
                  ))}
                </ol>
                {!draft.scenes.length && scenes}
              </section>
              {scene && (
                <section className="cb-paper-panel">
                  <p className="cb-caption">
                    <Pencil size={15} />
                    Escena {draft.scenes.indexOf(scene) + 1}
                  </p>
                  <h2>{scene.editorial?.headline || 'Guion de la escena'}</h2>
                  <NarrationEditor expanded project={draft.id} scene={scene} onCommand={command} />
                  {assistant}
                </section>
              )}
            </div>
          ) : view === 'settings' ? (
            <div className="cb-balanced">
              <section className="cb-paper-panel">
                <h2>Datos del montaje</h2>
                {settings}
              </section>
              <section className="cb-stack">
                <div className="cb-settings-cover">
                  <CabinaSleeve
                    title={draft.title}
                    identity={draft.id}
                    coverAssetId={draft.coverAssetId}
                  />
                </div>
                <ProjectEditions record={saved} save={session.savedRevision} expanded />
                <Link className="cb-quiet" href={url('session')}>
                  Administrar sesión del agente
                </Link>
              </section>
            </div>
          ) : view === 'export' ? (
            <div className="cb-balanced">
              <section className="cb-paper-panel">
                <h2>Copia de vídeo</h2>
                <dl className="cb-meta">
                  <div>
                    <dt>Motor</dt>
                    <dd>{engineName[draft.engine]}</dd>
                  </div>
                  <div>
                    <dt>Formato</dt>
                    <dd>
                      {draft.canvas.width} × {draft.canvas.height} · MP4
                    </dd>
                  </div>
                  <div>
                    <dt>Duración</dt>
                    <dd>{programClock(draft.durationMs)}</dd>
                  </div>
                  <div>
                    <dt>Revisión</dt>
                    <dd>{saved.revision.slice(0, 8)}</dd>
                  </div>
                </dl>
                <ExportPanel
                  standalone
                  key={saved.document.id}
                  projectId={saved.document.id}
                  revision={saved.revision}
                  prepare={session.savedRevision}
                  dirty={session.hasUnsavedChanges()}
                  disabled={
                    !draft.scenes.length ||
                    !!session.conflict ||
                    session.resolving ||
                    session.replacingAudio ||
                    timingIssues.length > 0
                  }
                />
                {!draft.scenes.length && (
                  <p className="cb-muted">Añade una escena para exportar el vídeo.</p>
                )}
              </section>
              <section className="cb-stack">
                <h2>Guion y subtítulos</h2>
                <p>Descarga el texto y los tiempos de las escenas de este montaje.</p>
                <ProjectDownloads document={draft} />
                <Link className="cb-quiet" href="/jobs">
                  Consultar actividad
                </Link>
              </section>
            </div>
          ) : view === 'preview' ? (
            <div className="cb-full-preview">
              {monitor}
              {scenes}
            </div>
          ) : (
            <div className="cb-nle">
              <div className="cb-nle-left">
                {monitor}
                {scenes}
                <div className="cb-between cb-sequence-footer">
                  <span>
                    <span role="status">{currentStatus}</span> · {programClock(draft.durationMs)}
                  </span>
                  <div className="cb-editor-actions">
                    <Link className="cb-quiet" href={url('script')}>
                      <Pencil size={13} />
                      Editar guion
                    </Link>
                    <Link className="cb-quiet" href={url('settings')}>
                      <Grid2X2 size={15} />
                      Configurar proyecto
                    </Link>
                  </div>
                </div>
              </div>
              <aside className="cb-inspector">
                <div className="cb-between">
                  <h2>Inspector</h2>
                  <small>{programClock(selection.timeMs)}</small>
                </div>
                <div className="cb-inspector-tabs" aria-label="Secciones del inspector">
                  {(['Texto', 'Imagen', 'Capas', 'Audio', 'Escena'] as const).map((t) => (
                    <button
                      type="button"
                      key={t}
                      aria-pressed={tab === t}
                      onClick={() => {
                        setTab(t);
                        const target = scene?.layers.find((l) =>
                          t === 'Texto'
                            ? l.type === 'text'
                            : t === 'Imagen'
                              ? l.type === 'image' || l.type === 'video'
                              : t === 'Audio'
                                ? l.type === 'audio'
                                : false
                        );
                        if (scene && target) seek(selection.timeMs, scene.id, target.id);
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {!scene ? (
                  <p className="cb-muted">Añade una escena para editar sus capas.</p>
                ) : (
                  <>
                    {tab === 'Capas' && capLayers}
                    {tab === 'Escena' && (
                      <>
                        <NarrationEditor
                          expanded
                          project={draft.id}
                          scene={scene}
                          onCommand={command}
                        />
                        <SceneExtension
                          document={draft}
                          scene={scene}
                          asset={dependencies.asset}
                          onCommand={command}
                        />
                      </>
                    )}
                    {tab === 'Texto' && !layer && (
                      <button
                        type="button"
                        className="studio-secondary"
                        onClick={() =>
                          command({
                            type: 'add-layer',
                            sceneId: scene.id,
                            layer: titleLayer(scene, draft.canvas),
                          })
                        }
                      >
                        Añadir título
                      </button>
                    )}
                    {(tab === 'Imagen' || tab === 'Audio') && !layer && (
                      <>
                        <p className="cb-muted">
                          {tab === 'Imagen'
                            ? 'Esta escena aún no contiene imágenes ni vídeo.'
                            : 'Esta escena aún no tiene audio.'}
                        </p>
                        {capLayers}
                      </>
                    )}
                    {filtered.length > 1 && tab !== 'Capas' && tab !== 'Escena' && (
                      <label className="cb-form-label">
                        Capa
                        <select
                          value={layer?.id ?? ''}
                          onChange={(e) => seek(selection.timeMs, scene.id, e.target.value)}
                        >
                          {filtered.map((l, i) => (
                            <option key={l.id} value={l.id}>
                              {l.type === 'text'
                                ? l.text.slice(0, 40)
                                : ('assetId' in l && dependencies.asset(l.assetId)?.name) ||
                                  tab + ' ' + (i + 1)}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {tab === 'Texto' && layer?.type === 'text' && (
                      <TitleInspector
                        document={draft}
                        sceneId={scene.id}
                        layer={layer}
                        onCommand={command}
                      />
                    )}
                    {tab !== 'Escena' && (
                      <>
                        {layer?.type === 'audio' && scene && (
                          <AudioInspector
                            key={JSON.stringify([draft.id, scene.id, layer.id])}
                            scene={scene}
                            layer={layer}
                            onCommand={command}
                            onReplace={session.replaceAudio}
                          />
                        )}
                        {layer?.type === 'captions' && scene && (
                          <CaptionEditor
                            key={JSON.stringify([draft.id, scene.id, layer.id])}
                            engine={draft.engine}
                            scene={scene}
                            layer={layer}
                            selectedId={selection.captionId}
                            localMs={
                              selection.timeMs - sceneStartMs(draft, scene.id) - layer.startMs
                            }
                            onCommand={command}
                            onSeek={(cue) =>
                              seek(
                                Math.min(
                                  draft.durationMs - 1,
                                  sceneStartMs(draft, scene.id) + layer.startMs + cue.startMs
                                ),
                                scene.id,
                                layer.id,
                                cue.id,
                                'at-or-after'
                              )
                            }
                          />
                        )}
                        {layer && scene && (
                          <details
                            className="cb-layer-geometry"
                            open={tab !== 'Texto' || undefined}
                          >
                            <summary>Propiedades de la capa</summary>
                            <LayerInspector
                              key={layer.id}
                              sceneId={scene.id}
                              sceneDuration={scene.durationMs}
                              layer={layer}
                              canvas={draft.canvas}
                              asset={
                                'assetId' in layer ? dependencies.asset(layer.assetId) : undefined
                              }
                              manifest={
                                layer.type === 'component'
                                  ? dependencies.manifest(layer.componentRef)
                                  : undefined
                              }
                              onCommand={command}
                            />
                          </details>
                        )}
                      </>
                    )}
                  </>
                )}
                <details className="cb-inspector-more">
                  <summary>Configuración del proyecto</summary>
                  {settings}
                </details>
                <details className="cb-inspector-more">
                  <summary>Asistencia y propuestas</summary>
                  {assistant}
                </details>
              </aside>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
