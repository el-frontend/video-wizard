import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { ProjectDraft, ProjectRecord } from '@workspace/video-project';
import { projectRequest, projectsUrl } from '@/features/studio-projects/project-api';
import type { RevisionPage } from '@/server/services/studio/project-service';
import { CabinaDeck } from '@/components/cabina/cabina-deck';
import { engineName } from '@/features/studio-projects/project-labels';
import { DocumentComparison } from './document-comparison';
import { projectViewUrl } from './project-navigation';

const labels = {
  create: 'Creación',
  save: 'Edición',
  restore: 'Restauración',
  duplicate: 'Copia',
  import: 'Importación',
  repair: 'Reparación',
};
export function RevisionHistory({
  record,
  draft,
  compare,
  revision,
  disabled,
  onRestore,
}: {
  record: ProjectRecord;
  draft: ProjectDraft;
  compare?: boolean;
  revision?: string;
  disabled: boolean;
  onRestore: (target: string) => void;
}) {
  const [page, setPage] = useState<RevisionPage | null>(null);
  const [selected, select] = useState(revision ?? record.revision);
  const [loadedSnapshot, setSnapshot] = useState<ProjectRecord>();
  const snapshot =
    selected === record.revision
      ? record
      : loadedSnapshot?.revision === selected
        ? loadedSnapshot
        : undefined;
  const [error, setError] = useState(''),
    [readFailure, setReadFailure] = useState<{ id: string; message: string }>(),
    [loading, setLoading] = useState(false);
  const readError = readFailure?.id === selected ? readFailure.message : '';
  const url = projectsUrl + '/' + encodeURIComponent(record.document.id) + '/revisions';
  const list = useCallback(
    async (cursor: string | null, signal?: AbortSignal) => {
      setLoading(true);
      setError('');
      try {
        const next = await projectRequest<RevisionPage>(
          url + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
          { signal }
        );
        if (!signal?.aborted)
          setPage((prev) =>
            cursor && prev ? { ...next, items: [...prev.items, ...next.items] } : next
          );
      } catch (cause) {
        if (!signal?.aborted)
          setError(cause instanceof Error ? cause.message : 'No se pudo leer el historial.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [url]
  );
  useEffect(() => {
    const controller = new AbortController();
    void projectRequest<RevisionPage>(url, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setPage(result);
          setError('');
        }
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [url, record.revision]);
  useEffect(() => {
    const controller = new AbortController();
    if (selected === record.revision) return;
    void projectRequest<ProjectRecord>(url + '/' + encodeURIComponent(selected), {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) {
          setSnapshot(value);
          setReadFailure(undefined);
        }
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setReadFailure({ id: selected, message: cause.message });
      });
    return () => controller.abort();
  }, [record, selected, url]);
  return (
    <div className="cb-history-view">
      <div className="cb-history-list">
        <h2>Revisiones guardadas</h2>
        <ol>
          {page?.items.map((r) => (
            <li key={r.revision}>
              <button
                type="button"
                aria-pressed={selected === r.revision}
                onClick={() => select(r.revision)}
              >
                <span>
                  <strong>
                    {labels[r.operation]} · {r.revision.slice(0, 8)}
                  </strong>
                  <small>
                    <time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleString('es')}</time>
                  </small>
                </span>
                {r.revision === record.revision && <span>Actual</span>}
              </button>
            </li>
          ))}
        </ol>
        {page?.nextCursor && (
          <button
            className="studio-secondary"
            disabled={loading}
            onClick={() => void list(page.nextCursor)}
          >
            Cargar revisiones anteriores
          </button>
        )}
        {loading && <p role="status">Cargando historial…</p>}
        {error && <p role="alert">{error}</p>}
      </div>
      <section className="cb-stack">
        {readError && <p role="alert">{readError}</p>}
        {snapshot ? (
          <>
            <div className="cb-between">
              <h2>Revisión {snapshot.revision.slice(0, 8)}</h2>
              {!compare && (
                <Link
                  className="cb-quiet"
                  href={
                    projectViewUrl(record.document.id, 'compare') +
                    '&revision=' +
                    encodeURIComponent(snapshot.revision)
                  }
                >
                  Comparar borrador
                </Link>
              )}
            </div>
            {compare ? (
              <DocumentComparison base={snapshot.document} next={draft} />
            ) : (
              <CabinaDeck
                title={snapshot.document.title}
                coverAssetId={snapshot.document.coverAssetId}
                projectId={snapshot.document.id}
                durationMs={snapshot.document.durationMs}
                revision={snapshot.revision}
                engine={engineName[snapshot.document.engine]}
              />
            )}
            {snapshot.revision !== record.revision && (
              <button
                type="button"
                className="studio-secondary"
                disabled={disabled}
                onClick={() => onRestore(snapshot.revision)}
              >
                Restaurar esta revisión
              </button>
            )}
          </>
        ) : (
          !readError && <p role="status">Cargando revisión…</p>
        )}
      </section>
    </div>
  );
}
