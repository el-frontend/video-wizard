'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

export function CopyCommand({ command, label }: { command: string; label: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  const Icon = status === 'copied' ? Check : Copy;
  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium hover:bg-accent"
        aria-label={(status === 'copied' ? 'Copiado ' : 'Copiar ') + label}
        onClick={copy}
      >
        <Icon size={14} aria-hidden="true" />
        {status === 'copied' ? 'Copiado' : 'Copiar'}
      </button>
      <span role="status" className={status === 'failed' ? 'text-xs' : 'sr-only'}>
        {status === 'copied'
          ? 'Comando copiado.'
          : status === 'failed'
            ? 'Selecciona el comando para copiarlo.'
            : ''}
      </span>
    </>
  );
}
