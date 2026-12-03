'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  Disc3,
  FileText,
  MessageSquare,
  Pencil,
  Terminal,
} from 'lucide-react';
import type { CreativeTurn, CompanionRequest, ProjectRecord } from '@workspace/video-project';
import { CabinaDeck } from '@/components/cabina/cabina-deck';
import { engineName } from '@/features/studio-projects/project-labels';
import { projectRequest } from '@/features/studio-projects/project-api';
import {
  ConnectSession,
  type SessionConnection,
} from '@/features/studio-designer/components/connect-session';
import { Waveform } from '@/features/studio-designer/components/program-transport';
import {
  ProjectNavigation,
  projectViewUrl,
  type ProjectView,
} from '@/features/studio-designer/components/project-navigation';
import { ProposalReview } from '@/features/studio-designer/components/proposal-review';
import {
  RequestReceipt,
  requestStatuses,
} from '@/features/studio-designer/components/request-receipt';
import { useCompanion } from '@/features/studio-designer/hooks/use-companion';
import { useTabDraft } from '../hooks/use-tab-draft';
import { useCreativeChat } from '../hooks/use-creative-chat';
import { FirstIdeaComposer } from './first-idea-composer';
import { IdeaComposer } from './idea-composer';
import '@/features/studio-designer/cabina-editor.css';

const selection = { sceneId: null, layerId: null, captionId: null, timeMs: 0 } as const;
const authors = { studio: 'Estudio', codex: 'Codex', claude: 'Claude Code' };

function UserMessage({ text, status }: { text: string; status?: string }) {
  return (
    <article className="cb-turn">
      <span className="cb-avatar" aria-hidden="true">
        T
      </span>
      <div>
        <div className="cb-turn-head">
          <strong>Tú</strong>
          {status && <small>{status}</small>}
        </div>
        <p>{text}</p>
      </div>
    </article>
  );
}

function Turn({
  turn,
  project,
  receipt,
}: {
  turn: CreativeTurn;
  project: string;
  receipt?: CompanionRequest;
}) {
  return (
    <li>
      {turn.prompt && (
        <UserMessage
          text={turn.prompt}
          status={
            turn.status === 'draft'
              ? 'Pendiente de vincular'
              : turn.status === 'queued' && receipt
                ? requestStatuses[receipt.status]
                : undefined
          }
        />
      )}
      {(turn.reply ||
        turn.status === 'pending' ||
        turn.status === 'failed' ||
        turn.artifacts.length > 0) && (
        <article className="cb-turn">
          <span className="cb-avatar cb-agent-avatar" aria-hidden="true">
            <Terminal size={15} />
          </span>
          <div>
            <div className="cb-turn-head">
              <strong>{authors[turn.source]}</strong>
            </div>
            {turn.reply && <p>{turn.reply}</p>}
            {turn.status === 'pending' && <p>Preparando respuesta…</p>}
            {turn.status === 'failed' && (
              <p>La respuesta quedó incompleta. Puedes volver a enviar el mensaje.</p>
            )}
            {turn.artifacts.map((a) =>
              a.kind === 'proposal' ? (
                <Link
                  key={a.kind + a.id}
                  className="cb-quiet"
                  href={
                    projectViewUrl(project, 'proposal') + '&proposal=' + encodeURIComponent(a.id)
                  }
                >
                  <Pencil size={14} />
                  Revisar propuesta
                </Link>
              ) : (
                <a
                  key={a.kind + a.id}
                  className="cb-quiet"
                  href={'/api/studio/assets/' + encodeURIComponent(a.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <FileText size={14} />
                  Ver recurso generado
                </a>
              )
            )}
          </div>
        </article>
      )}
    </li>
  );
}

export function NewCreativeChat({ ownerId, voice }: { ownerId: string; voice?: boolean }) {
  if (voice)
    return (
      <section className="studio-workspace cb-editor-workspace" lang="es">
        <div className="cb-editor-wrap cb-voice-workspace">
          <header className="cb-page-title">
            <h1>Nota de voz</h1>
            <p>Prepara la primera idea de tu proyecto con una grabación.</p>
          </header>
          <FirstIdeaComposer ownerId={ownerId} expanded showVoice />
        </div>
      </section>
    );
  return (
    <section lang="es" className="studio-workspace cb-editor-workspace">
      <div className="cb-editor-wrap">
        <header className="cb-page-title">
          <h1>Nuevo chat</h1>
          <p>La primera idea abre un proyecto con su propio historial.</p>
        </header>
        <div className="cb-balanced">
          <div className="cb-draft-sheet">
            <small>Pista de voz</small>
            <Waveform />
            <small>00:00</small>
          </div>
          <section>
            <h2>¿Qué tienes en mente?</h2>
            <FirstIdeaComposer ownerId={ownerId} expanded />
          </section>
        </div>
      </div>
    </section>
  );
}

export function CreativeStudio({
  ownerId,
  initial,
  initialHistory,
  connection,
  view = 'chat',
  proposal,
}: {
  ownerId: string;
  initial: ProjectRecord;
  initialHistory: CreativeTurn[];
  connection: SessionConnection;
  view?: ProjectView;
  proposal?: string;
}) {
  const chat = useCreativeChat(ownerId, initial, initialHistory);
  const doc = chat.record.document,
    project = doc.id;
  const studio = useCompanion(project, true);
  const [editedDraft, updateDraft] = useState<string>();
  const draftKey = 'studio:message:' + ownerId + ':' + project;
  const restoredDraft = useTabDraft(draftKey);
  const draft = editedDraft ?? restoredDraft;
  function setDraft(message: string) {
    updateDraft(message);
    try {
      if (message) sessionStorage.setItem(draftKey, message);
      else sessionStorage.removeItem(draftKey);
    } catch {
      /* Keep editing in memory. */
    }
  }
  const [kind, setKind] = useState<'storyboard' | 'component'>('storyboard');
  const router = useRouter();
  const log = useRef<HTMLOListElement>(null);
  const chosen =
    !studio.target?.unavailable && studio.bindings.find((b) => b.bindingId === studio.target?.id);
  const receipts = studio.receipts.filter((r) => r.creative);
  const recorded = new Set(chat.history.flatMap((t) => (t.requestId ? [t.requestId] : [])));
  const pending = receipts.filter((r) => !recorded.has(r.id)).reverse();
  const last = chat.history.at(-1)?.id,
    sent = pending.at(-1)?.id;
  const sessionHref = projectViewUrl(project, 'session');
  const chatHref = projectViewUrl(project);
  const hasDraft = chat.history.some((t) => t.status === 'draft');
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [last, sent]);
  async function send() {
    if (!chosen || !draft.trim()) return;
    await studio.run(async () => {
      const base = await chat.refreshProject();
      await studio.send({
        provider: chosen.provider,
        bindingId: chosen.bindingId,
        selection,
        creative: true,
        kind,
        baseRevision: base.revision,
        engine: base.document.engine,
        message: draft.trim(),
      });
      setDraft('');
    });
  }

  return (
    <section lang="es" className="studio-workspace cb-editor-workspace">
      <ProjectNavigation project={project} title={doc.title} active={view} />
      <div className="cb-editor-wrap">
        {view === 'voice' ? (
          <div className="cb-voice-workspace">
            <header className="cb-page-title">
              <h1>Nota de voz</h1>
              <p>{doc.title}</p>
            </header>
            <IdeaComposer
              label={chosen ? 'Mensaje para ' + authors[chosen.provider] : 'Borrador de mensaje'}
              placeholder="Prepara tu mensaje…"
              value={draft}
              onChange={setDraft}
              showVoice
              busy={studio.busy}
              submit={chosen ? 'Enviar' : 'Conectar para enviar'}
              onSend={chosen ? send : () => router.push(sessionHref)}
            />
            <Link className="cb-quiet cb-below" href={chatHref}>
              Volver a la conversación
            </Link>
          </div>
        ) : view === 'session' ? (
          <>
            <header className="cb-page-title">
              <h1>Sesión del agente</h1>
              <p>Continúa el proyecto en la conversación de Codex o Claude Code que elijas.</p>
            </header>
            <div className="cb-balanced">
              <ConnectSession key={project} project={project} connection={connection} />
              <section className="cb-stack">
                <h2>{doc.title}</h2>
                <dl className="cb-meta">
                  <div>
                    <dt>Estado</dt>
                    <dd>
                      {!studio.ready
                        ? 'Consultando…'
                        : chosen
                          ? 'Conversación vinculada'
                          : 'Pendiente de vincular'}
                    </dd>
                  </div>
                  <div>
                    <dt>Motor</dt>
                    <dd>{engineName[doc.engine]}</dd>
                  </div>
                </dl>
                {(studio.bindings.length > 0 || studio.target?.unavailable) && (
                  <label className="cb-form-label">
                    Conversación vinculada
                    <select
                      value={studio.target?.unavailable ? '' : (studio.target?.id ?? '')}
                      onChange={(e) => studio.selectBinding(e.target.value)}
                    >
                      {studio.target?.unavailable && (
                        <option value="" disabled>
                          Sesión no disponible
                        </option>
                      )}
                      {studio.bindings.map((b) => (
                        <option key={b.bindingId} value={b.bindingId}>
                          {authors[b.provider]} · {b.bindingId.slice(0, 8)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="cb-editor-actions">
                  <Link className="studio-secondary" href={chatHref}>
                    <MessageSquare size={15} />
                    Abrir chat
                  </Link>
                  {chosen && (
                    <button
                      className="cb-quiet"
                      disabled={studio.busy}
                      onClick={() =>
                        void studio.run(async () => {
                          await projectRequest(
                            '/api/studio/projects/' +
                              project +
                              '/pairing?bindingId=' +
                              encodeURIComponent(chosen.bindingId),
                            { method: 'DELETE' }
                          );
                        })
                      }
                    >
                      Desvincular sesión
                    </button>
                  )}
                </div>
                {hasDraft && (
                  <p className="cb-muted">Tu primera idea se enviará a la sesión que vincules.</p>
                )}
              </section>
            </div>
          </>
        ) : view === 'proposal' ? (
          <>
            <header className="cb-page-title">
              <h1>Revisar propuesta</h1>
              <p>
                {doc.title} · Revisión {chat.record.revision.slice(0, 8)}
              </p>
            </header>
            <ProposalReview
              key={proposal ?? project}
              initialProposalId={proposal}
              standalone
              record={chat.record}
              refreshKey={chat.history.flatMap((t) => t.artifacts.map((a) => a.id)).join(',')}
              disabled={studio.busy}
              onApply={chat.applyProposal}
              onListed={() => {}}
            />
            <Link className="cb-quiet cb-below" href={chatHref}>
              <MessageSquare size={15} />
              Volver a la conversación
            </Link>
          </>
        ) : (
          <div className="cb-chat-grid">
            <section className="cb-chat-deck">
              <div className="cb-caption">
                <Disc3 size={14} />
                Reproductor del proyecto
              </div>
              <h2 className="cb-project-hero">{doc.title}</h2>
              <CabinaDeck
                title={doc.title}
                coverAssetId={doc.coverAssetId}
                projectId={project}
                engine={engineName[doc.engine]}
                durationMs={doc.durationMs}
                revision={chat.record.revision}
              />
              <div className="cb-between cb-below">
                <small>
                  {doc.scenes.length} {doc.scenes.length === 1 ? 'escena' : 'escenas'} ·{' '}
                  {engineName[doc.engine]}
                </small>
                <Link className="cb-quiet" href={projectViewUrl(project, 'designer')}>
                  <ArrowUpRight size={15} />
                  Abrir secuencia
                </Link>
              </div>
            </section>
            <section className="cb-conversation">
              <div className="cb-caption">
                <MessageSquare size={14} />
                Chat del proyecto
              </div>
              <h1>Conversación</h1>
              {chat.history.length || pending.length ? (
                <ol
                  className="cb-chat-log"
                  role="log"
                  aria-label="Historial de la conversación"
                  tabIndex={0}
                  ref={log}
                >
                  {chat.history.map((t) => (
                    <Turn
                      key={t.id}
                      turn={t}
                      project={project}
                      receipt={receipts.find((r) => r.id === t.requestId)}
                    />
                  ))}
                  {pending.map((r) => (
                    <li key={r.id}>
                      <UserMessage text={r.message} status={requestStatuses[r.status]} />
                      {r.proposalId && (
                        <Link
                          className="cb-quiet"
                          href={
                            projectViewUrl(project, 'proposal') +
                            '&proposal=' +
                            encodeURIComponent(r.proposalId)
                          }
                        >
                          Revisar propuesta
                        </Link>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="cb-empty-chat">
                  <h3>Empieza la conversación</h3>
                  <p>Cuenta qué quieres que sienta quien vea el vídeo.</p>
                </div>
              )}
              {chat.historyError && (
                <p role="status" className="cb-muted">
                  {chat.historyError}
                </p>
              )}
              {chosen ? (
                <IdeaComposer
                  label={'Mensaje para ' + authors[chosen.provider]}
                  placeholder={'Escribe a ' + authors[chosen.provider] + '…'}
                  value={draft}
                  onChange={setDraft}
                  busy={studio.busy}
                  onSend={send}
                />
              ) : (
                <div className="cb-callout">
                  {!studio.ready
                    ? 'Consultando la sesión del proyecto…'
                    : 'Elige la sesión que continuará este proyecto.'}{' '}
                  <Link className="cb-quiet" href={sessionHref}>
                    Conectar agente
                  </Link>
                </div>
              )}
              <div className="cb-chat-links">
                {chosen && (
                  <span>
                    <BadgeCheck size={14} />
                    {authors[chosen.provider]}
                  </span>
                )}
                <Link className="cb-quiet" href={sessionHref}>
                  {chosen ? 'Cambiar de sesión' : 'Sesión del agente'}
                </Link>
                <Link className="cb-quiet" href={projectViewUrl(project, 'proposal')}>
                  Revisar propuestas
                </Link>
              </div>
              {chosen && (
                <details className="cb-fine-options">
                  <summary>Opciones del mensaje</summary>
                  <label className="cb-form-label">
                    Tipo de solicitud
                    <select
                      value={kind}
                      onChange={(e) =>
                        setKind(e.target.value === 'component' ? 'component' : 'storyboard')
                      }
                    >
                      <option value="storyboard">Chat y storyboard</option>
                      <option value="component">Componente</option>
                    </select>
                  </label>
                </details>
              )}
              {!chosen && studio.ready && (
                <Link className="cb-quiet" href={projectViewUrl(project, 'voice')}>
                  Preparar una nota de voz
                </Link>
              )}
              {receipts.length > 0 && (
                <details className="cb-fine-options">
                  <summary>Envíos a la sesión</summary>
                  <ol>
                    {receipts.map((r) => (
                      <RequestReceipt key={r.id} request={r} />
                    ))}
                  </ol>
                </details>
              )}
            </section>
          </div>
        )}
        {studio.error && (
          <p role="alert" className="studio-warning">
            {studio.error}
          </p>
        )}
      </div>
    </section>
  );
}
