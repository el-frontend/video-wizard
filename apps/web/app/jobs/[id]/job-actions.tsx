'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useJobRefresh } from '../use-job-refresh';
import { projectRequest } from '@/features/studio-projects/project-api';

export function JobActions({
  id,
  active,
  canCancel,
  canRetry,
  projectId,
  revision,
}: {
  id: string;
  active: boolean;
  canCancel: boolean;
  canRetry: boolean;
  projectId?: string;
  revision?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const retryKey = useRef('');
  useJobRefresh(active);
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (canCancel) {
        await projectRequest('/api/studio/exports/' + id + '/cancel', { method: 'POST' });
        router.refresh();
      } else if (canRetry && projectId && revision) {
        retryKey.current ||= crypto.randomUUID();
        const result = await projectRequest<{ id: string }>(
          '/api/studio/projects/' + projectId + '/exports',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ baseRevision: revision, idempotencyKey: retryKey.current }),
          }
        );
        router.push('/jobs/' + result.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo actualizar el trabajo.');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  if (!canCancel && !canRetry) return null;
  return (
    <div className="production-stack">
      <button
        type="button"
        disabled={busy}
        className={canCancel ? 'production-secondary' : 'production-action'}
        onClick={submit}
      >
        {busy ? 'Actualizando…' : canCancel ? 'Cancelar trabajo' : 'Reintentar esta revisión'}
      </button>
      {error && (
        <p role="alert" className="production-alert">
          {error}
        </p>
      )}
    </div>
  );
}
