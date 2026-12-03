'use client';
import { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { applyCommand } from '@workspace/video-project';
import { DocumentComparison } from './document-comparison';
import { projectViewUrl } from './project-navigation';
import type {
  Diagnostic,
  ProposalDelivery,
  ProjectRecord,
  PreviewHandle,
} from '@workspace/video-project';
import { projectRequest } from '@/features/studio-projects/project-api';
import { StudioProjectPreview } from './studio-project-preview';
type Summary = { id: string; status: 'invalid' | 'ready' | 'applied'; baseRevision: string };
type Detail = Summary & {
  input: ProposalDelivery;
  moduleHash: string | null;
  samples?: { frame: number; sha256: string }[];
  diagnostics: Diagnostic[];
};
export function ProposalReview({
  record,
  disabled,
  onApply,
  onListed,
  initialProposalId,
  refreshKey,
  standalone = false,
}: {
  record: ProjectRecord;
  initialProposalId?: string;
  refreshKey?: string;
  standalone?: boolean;
  disabled: boolean;
  onListed: () => void;
  onApply: (proposalId: string, baseRevision: string) => Promise<unknown>;
}) {
  const selectId = useId();
  const path = '/api/studio/projects/' + encodeURIComponent(record.document.id) + '/proposals';
  const [open, setOpen] = useState(standalone || !!initialProposalId),
    [list, setList] = useState<Summary[]>([]),
    [selected, setSelected] = useState(initialProposalId ?? ''),
    [loaded, setDetail] = useState<Detail>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [preview, setPreview] = useState(false),
    [transport, setTransport] = useState<PreviewHandle | null>(null);
  const [reference, setReference] = useState<ProjectRecord>();
  const [loadedKey, setLoadedKey] = useState('');
  const key = JSON.stringify([path, selected, record.revision, refreshKey]);
  const loading = loadedKey !== key;
  const detail = loaded?.id === selected ? loaded : undefined;
  const base =
    detail?.baseRevision === record.revision
      ? record
      : reference?.revision === detail?.baseRevision
        ? reference
        : undefined;
  const proposed = useMemo(() => {
    if (!detail || !base) return undefined;
    try {
      return detail.input.commands.reduce(applyCommand, base.document);
    } catch {
      return undefined;
    }
  }, [detail, base]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    (async () => {
      const summaries = await projectRequest<Summary[]>(path, options);
      if (controller.signal.aborted) return;
      setList(summaries);
      if (standalone && !selected && summaries[0]) setSelected(summaries[0].id);
      if (selected) {
        const row = await projectRequest<Detail>(path + '/' + selected, options);
        if (!controller.signal.aborted) setDetail(row);
        if (standalone && row.baseRevision !== record.revision) {
          const original = await projectRequest<ProjectRecord>(
            '/api/studio/projects/' + record.document.id + '/revisions/' + row.baseRevision,
            options
          );
          if (!controller.signal.aborted) setReference(original);
        }
      }
    })()
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadedKey(key);
      });
    return () => controller.abort();
  }, [open, path, selected, record.revision, record.document.id, key, standalone]);
  async function decide(action: 'apply' | 'library') {
    if (!detail || busy) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'apply') {
        setPreview(false);
        await onApply(detail.id, detail.baseRevision);
        setNotice('La propuesta se guardó como una nueva revisión.');
      } else {
        await projectRequest(path + '/' + detail.id + '/library', { method: 'POST' });
        setNotice('Versión guardada en biblioteca.');
        onListed();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la operación.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className={standalone ? 'cb-proposal-review' : 'edit-panel'}
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Revisar propuestas</summary>
      {open && (
        <>
          <label htmlFor={selectId}>Propuesta</label>
          <select
            id={selectId}
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setPreview(false);
              setNotice('');
              setError('');
            }}
          >
            <option value="">Selecciona una propuesta</option>
            {list.map((r, i) => (
              <option key={r.id} value={r.id}>
                {list.length - i} ·{' '}
                {
                  {
                    invalid: 'Requiere corrección',
                    ready: 'Lista para revisar',
                    applied: 'Aplicada',
                  }[r.status]
                }
              </option>
            ))}
          </select>
          {loading && <p role="status">Cargando propuestas…</p>}
          {!loading && !error && !list.length && (
            <div className="cb-empty-chat">
              <h3>No hay propuestas pendientes</h3>
              <p>
                Envía un mensaje a la sesión vinculada para pedir un storyboard o un componente.
              </p>
            </div>
          )}
          {detail && (
            <>
              <p>
                {detail.input.kind === 'component'
                  ? (detail.input.name ?? 'Componente generado')
                  : 'Storyboard'}{' '}
                · {detail.input.commands.length} cambios
              </p>
              {standalone && base && proposed && (
                <DocumentComparison
                  base={base.document}
                  next={proposed}
                  before="Versión de partida"
                  after="Propuesta de la sesión"
                />
              )}
              {detail.diagnostics.map((d, i) => (
                <p key={i} role="status">
                  {d.message}
                </p>
              ))}
              {!!detail.samples?.length && (
                <details>
                  <summary>Fotogramas revisados</summary>
                  <ul>
                    {detail.samples.map((s) => (
                      <li key={s.frame}>
                        <a
                          href={path + '/' + detail.id + '/samples/' + s.frame}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Fotograma {s.frame}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <details>
                <summary>Archivos y cambios</summary>
                <pre>{JSON.stringify(detail.input, null, 2)}</pre>
              </details>
              {detail.status !== 'invalid' && (
                <button type="button" className="edit-button" onClick={() => setPreview((v) => !v)}>
                  {preview ? 'Cerrar vista previa' : 'Previsualizar propuesta'}
                </button>
              )}
              {preview && (
                <>
                  <div style={{ aspectRatio: '16/9' }}>
                    <StudioProjectPreview
                      projectId={record.document.id}
                      revision={detail.baseRevision}
                      proposalId={detail.id}
                      onReady={setTransport}
                    />
                  </div>
                  <button
                    type="button"
                    className="edit-button"
                    disabled={!transport}
                    onClick={() => transport?.play()}
                  >
                    Reproducir propuesta
                  </button>
                  <button
                    type="button"
                    className="edit-button"
                    disabled={!transport}
                    onClick={() => transport?.pause()}
                  >
                    Pausar propuesta
                  </button>
                </>
              )}
              {detail.status === 'ready' && record.revision !== detail.baseRevision && (
                <p>
                  El proyecto cambió desde esta propuesta. Pide una propuesta sobre la revisión
                  actual.{' '}
                  <Link
                    className="cb-quiet"
                    href={
                      projectViewUrl(record.document.id, 'compare') +
                      '&revision=' +
                      detail.baseRevision
                    }
                  >
                    Comparar revisiones
                  </Link>
                </p>
              )}
              {detail.status === 'ready' && (
                <button
                  type="button"
                  className="edit-button"
                  disabled={disabled || busy || record.revision !== detail.baseRevision}
                  onClick={() => void decide('apply')}
                >
                  Aplicar propuesta
                </button>
              )}
              {detail.status === 'applied' && detail.input.kind === 'component' && (
                <button
                  type="button"
                  className="edit-button"
                  disabled={busy}
                  onClick={() => void decide('library')}
                >
                  Guardar en biblioteca
                </button>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
        </>
      )}
    </details>
  );
}
