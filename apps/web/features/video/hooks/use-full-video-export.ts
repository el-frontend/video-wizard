'use client';

import { useRef, useState } from 'react';
import { authenticatedFetch, workspaceIdentity } from '@/lib/authenticated-fetch';
import type { CaptionTemplate } from '@/remotion/types';
import type { SubtitleSegment } from '@/server/types/video-render';

export function useFullVideoExport({
  sourceAssetId,
  sourceDurationMs,
  subtitles,
  template,
}: {
  sourceAssetId: string;
  sourceDurationMs: number;
  subtitles: SubtitleSegment[];
  template: CaptionTemplate;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [job, setJob] = useState('');
  const inFlight = useRef(false);
  async function submit() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setJob('');
    const operation = workspaceIdentity();
    try {
      const response = await authenticatedFetch('/api/render-with-subtitles', {
        method: 'POST',
        signal: operation.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceAssetId,
          sourceDurationMs,
          subtitles,
          template,
          aspectRatio: '9:16',
        }),
      });
      const receipt = await response.json().catch(() => null);
      operation.signal.throwIfAborted();
      if (!response.ok || !receipt?.success || !receipt.data?.jobId) {
        const fallback =
          response.status === 413
            ? 'El envío supera el tamaño permitido para esta exportación.'
            : 'No se pudo encolar la exportación.';
        throw new Error(receipt?.message || receipt?.error || fallback);
      }
      setJob(receipt.data.jobId);
    } catch (cause) {
      if (!operation.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudo exportar el vídeo.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { busy, error, job, onExport: submit };
}
