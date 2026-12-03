'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { EngineId, ProjectRecord } from '@workspace/video-project';
import {
  notifyProjectSaved,
  projectRequest,
  projectsUrl,
} from '@/features/studio-projects/project-api';
import { useTabDraft } from '../hooks/use-tab-draft';
import { IdeaComposer } from './idea-composer';
import '@/features/studio-designer/cabina-editor.css';

interface FirstIdeaDraft {
  id: string;
  message: string;
  engine: EngineId;
}

export function FirstIdeaComposer({
  ownerId,
  expanded = false,
  showVoice = false,
}: {
  ownerId: string;
  expanded?: boolean;
  showVoice?: boolean;
}) {
  const router = useRouter();
  const key = 'studio:first-idea:' + ownerId;
  const [typedMessage, setMessage] = useState<string>();
  const [chosenEngine, setEngine] = useState<EngineId>();
  const stored = useTabDraft(key);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const flight = useRef(false);
  const pending = useRef<FirstIdeaDraft | null>(null);
  const restored = useMemo(() => {
    try {
      const previous: FirstIdeaDraft | null = JSON.parse(stored || 'null');
      return previous &&
        typeof previous.message === 'string' &&
        typeof previous.id === 'string' &&
        ['remotion', 'hyperframes'].includes(previous.engine)
        ? previous
        : null;
    } catch {
      return null;
    }
  }, [stored]);
  const message = typedMessage ?? restored?.message ?? '';
  const engine = chosenEngine ?? restored?.engine ?? 'hyperframes';
  async function create() {
    const idea = message.trim();
    if (!idea || flight.current) return;
    flight.current = true;
    setBusy(true);
    setError('');
    let current = pending.current ?? restored;
    if (!current || current.message !== idea || current.engine !== engine) {
      current = { id: crypto.randomUUID(), message: idea, engine };
      pending.current = current;
    }
    try {
      try {
        sessionStorage.setItem(key, JSON.stringify(current));
      } catch {
        /* Per-tab retry is still available. */
      }
      const record = await projectRequest<ProjectRecord>(projectsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: Array.from(idea.split('\n')[0]!).slice(0, 96).join(''),
          engine,
          firstIdea: { id: current.id, message: idea },
        }),
      });
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* Nothing to clear. */
      }
      notifyProjectSaved(ownerId);
      router.push('/create?project=' + encodeURIComponent(record.document.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear el proyecto.');
      setBusy(false);
      flight.current = false;
    }
  }
  return (
    <div className="cb-first-idea">
      <IdeaComposer
        label="Idea para un nuevo vídeo"
        placeholder={
          expanded ? 'Quiero crear un vídeo sobre…' : 'Escribe una idea para un nuevo vídeo…'
        }
        value={message}
        onChange={setMessage}
        onSend={create}
        busy={busy}
        showVoice={showVoice}
        submit={expanded ? 'Crear y conectar' : 'Crear proyecto'}
      />
      {expanded && (
        <label className="cb-form-label">
          Motor de composición
          <select
            value={engine}
            disabled={busy}
            onChange={(e) => setEngine(e.target.value === 'remotion' ? 'remotion' : 'hyperframes')}
          >
            <option value="hyperframes">HyperFrames</option>
            <option value="remotion">Remotion</option>
          </select>
        </label>
      )}
      {error && (
        <p role="alert" className="studio-warning">
          {error}
        </p>
      )}
    </div>
  );
}
