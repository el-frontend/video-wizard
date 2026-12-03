'use client';

import Link from 'next/link';
import { Activity } from 'lucide-react';

export function ExportControls({
  busy,
  error,
  job,
  onExport,
}: {
  busy: boolean;
  error: string;
  job: string;
  onExport: () => void;
}) {
  return (
    <div className="production-stack">
      <button type="button" className="production-action" onClick={onExport} disabled={busy}>
        {busy ? 'Enviando…' : 'Exportar vídeo completo'}
      </button>
      {job && (
        <div className="production-callout" role="status">
          Exportación en cola.{' '}
          <Link className="production-link" href={'/jobs/' + job}>
            <Activity aria-hidden="true" />
            Ver trabajo
          </Link>
        </div>
      )}
      {error && (
        <p className="production-alert" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
