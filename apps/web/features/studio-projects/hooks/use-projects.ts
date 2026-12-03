'use client';

import { useSessionRecovery } from '@/features/auth/lib/use-session-recovery';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectPage } from '@workspace/video-project';
import { onProjectSaved, projectRequest, projectsUrl } from '../project-api';

export function useProjects(initial: ProjectPage, ownerId: string) {
  const recovery = useSessionRecovery();
  const [page, setPage] = useState(initial);
  const [reading, setReading] = useState<'refresh' | 'more' | null>(null);
  const [error, setError] = useState('');
  const pageRequest = useRef<AbortController | null>(null);

  const readPage = useCallback(async (cursor?: string) => {
    if (cursor && pageRequest.current) return;
    pageRequest.current?.abort();
    const request = new AbortController();
    pageRequest.current = request;
    setReading(cursor ? 'more' : 'refresh');
    if (cursor) setError('');
    try {
      const query = cursor ? '?' + new URLSearchParams({ cursor }) : '';
      const next = await projectRequest<ProjectPage>(projectsUrl + query, {
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      if (!cursor) {
        setPage(next);
        return;
      }
      setPage((previous) => {
        const ids = new Set(previous.items.map((item) => item.id));
        return {
          items: [...previous.items, ...next.items.filter((item) => !ids.has(item.id))],
          nextCursor: next.nextCursor,
        };
      });
    } catch (cause) {
      if (!request.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los proyectos.');
    } finally {
      if (pageRequest.current === request) {
        pageRequest.current = null;
        if (!request.signal.aborted) setReading(null);
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onProjectSaved(ownerId, () => void readPage());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Revalidate the server page after mount or session recovery and show the pending request.
    void readPage();
    return () => {
      unsubscribe();
      pageRequest.current?.abort();
    };
  }, [ownerId, readPage, recovery]);

  function more() {
    if (page.nextCursor) return readPage(page.nextCursor);
  }
  return { page, loadingPage: reading !== null, error, more, refresh: () => readPage() };
}
