'use client';

import { useEffect, useState } from 'react';
import { useSessionRecovery } from '@/features/auth/lib/use-session-recovery';
import { projectRequest } from '@/features/studio-projects/project-api';
import type { VoicePage } from './voice-types';

const empty: VoicePage = { voices: [], nextCursor: null };
type Query = { cursor: string | null };

export function useVoiceCatalog(connected: boolean) {
  const [query, setQuery] = useState<Query>({ cursor: null });
  const [result, setResult] = useState<{
    query: Query;
    recovery: number;
    page: VoicePage;
    error: string;
  }>();
  const recovery = useSessionRecovery();

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    const path =
      '/api/studio/voice/voices' +
      (query.cursor ? '?cursor=' + encodeURIComponent(query.cursor) : '');
    projectRequest<VoicePage>(path, { signal: controller.signal })
      .then((next) => {
        if (controller.signal.aborted) return;
        setResult((previous) => {
          const voices = new Map(
            (query.cursor ? (previous?.page.voices ?? []) : []).map((voice) => [voice.id, voice])
          );
          for (const voice of next.voices) voices.set(voice.id, voice);
          return {
            query,
            recovery,
            page: { voices: [...voices.values()], nextCursor: next.nextCursor },
            error: '',
          };
        });
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            query,
            recovery,
            page: previous?.page ?? empty,
            error: cause instanceof Error ? cause.message : 'No se pudieron cargar las voces.',
          }));
      });
    return () => controller.abort();
  }, [connected, query, recovery]);

  const loading = connected && (result?.query !== query || result.recovery !== recovery);
  return {
    ...(result?.page ?? empty),
    loading,
    error: loading ? '' : (result?.error ?? ''),
    load: (cursor: string | null) => setQuery({ cursor }),
  };
}
