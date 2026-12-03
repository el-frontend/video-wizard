'use client';

import { useEffect, useState } from 'react';
import type { CreativeTurn, ProjectRecord } from '@workspace/video-project';
import {
  notifyProjectSaved,
  ProjectRequestError,
  projectRequest,
  projectsUrl,
} from '@/features/studio-projects/project-api';

export function useCreativeChat(
  ownerId: string,
  initial: ProjectRecord,
  initialHistory: CreativeTurn[]
) {
  const [record, setRecord] = useState(initial);
  const [history, setHistory] = useState(initialHistory);
  const [historyError, setHistoryError] = useState('');
  const base = projectsUrl + '/' + initial.document.id;
  useEffect(() => {
    const controller = new AbortController();
    let polling = false;
    const timer = setInterval(async () => {
      if (polling || document.visibilityState === 'hidden') return;
      polling = true;
      try {
        const next = await projectRequest<CreativeTurn[]>(base + '/creative', {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setHistory(next);
          setHistoryError('');
        }
      } catch (cause) {
        if (!controller.signal.aborted)
          setHistoryError(
            cause instanceof Error ? cause.message : 'No se pudo actualizar la conversación.'
          );
      } finally {
        polling = false;
      }
    }, 3500);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [base]);
  async function refreshProject() {
    const latest = await projectRequest<ProjectRecord>(base);
    setRecord(latest);
    return latest;
  }
  async function applyProposal(id: string, baseRevision: string) {
    try {
      const next = await projectRequest<ProjectRecord>(base + '/proposals/' + id + '/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseRevision }),
      });
      setRecord(next);
      notifyProjectSaved(ownerId);
    } catch (problem) {
      if (problem instanceof ProjectRequestError && problem.current) setRecord(problem.current);
      throw problem;
    }
  }
  return { record, history, historyError, refreshProject, applyProposal };
}
