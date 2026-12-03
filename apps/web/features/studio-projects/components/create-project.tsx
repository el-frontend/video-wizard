'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { EngineId, ProjectRecord } from '@workspace/video-project';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { CabinaSleeve } from '@/components/cabina/cabina-sleeve';
import { CollectionHeading } from '@/features/studio-libraries/components/collection-heading';
import {
  ASPECT_RATIO_OPTIONS,
  getDimensions,
  type AspectRatio,
} from '@/features/video/lib/aspect-ratios';
import { notifyProjectSaved, projectRequest, projectsUrl } from '../project-api';

export function CreateProject({ ownerId }: { ownerId: string }) {
  const [title, setTitle] = useState('');
  const [engine, setEngine] = useState<EngineId>('remotion');
  const [ratio, setRatio] = useState<AspectRatio>('16:9');
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const flight = useRef<AbortController | null>(null);
  const attempt = useRef<{ signature: string; id: string } | null>(null);
  const router = useRouter();
  useEffect(() => () => flight.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || flight.current) return;
    const controller = new AbortController();
    flight.current = controller;
    setBusy(true);
    setError('');
    try {
      const message = idea.trim();
      const signature = JSON.stringify([title.trim(), engine, ratio, message]);
      if (attempt.current?.signature !== signature)
        attempt.current = { signature, id: crypto.randomUUID() };
      const record = await projectRequest<ProjectRecord>(projectsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          title: title.trim(),
          engine,
          canvas: { ...getDimensions(ratio), fps: 30 },
          ...(message && { firstIdea: { id: attempt.current.id, message } }),
        }),
      });
      if (controller.signal.aborted || record.ownerId !== ownerId) return;
      notifyProjectSaved(ownerId);
      router.push('/create?project=' + encodeURIComponent(record.document.id));
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudo crear el proyecto.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      flight.current = null;
    }
  }

  return (
    <section className="studio-workspace cb-collection" lang="es">
      <CollectionHeading title="Nuevo proyecto">
        <Link href="/projects" className="studio-secondary">
          <ArrowLeft size={16} /> Volver a proyectos
        </Link>
      </CollectionHeading>
      <div className="cb-split-equal">
        <form id="new-project" className="cb-pane cb-form" onSubmit={submit}>
          <fieldset disabled={busy}>
            <label>
              Nombre
              <input
                required
                maxLength={160}
                pattern={'.*\\S.*'}
                name="title"
                placeholder="Mi próximo vídeo"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <div className="cb-inline-fields">
              <label>
                Motor de composición
                <select
                  value={engine}
                  onChange={(e) =>
                    setEngine(e.target.value === 'hyperframes' ? 'hyperframes' : 'remotion')
                  }
                >
                  <option value="remotion">Remotion</option>
                  <option value="hyperframes">HyperFrames</option>
                </select>
              </label>
              <label>
                Formato
                <select value={ratio} onChange={(e) => setRatio(e.target.value as AspectRatio)}>
                  {ASPECT_RATIO_OPTIONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Primera idea <small>Opcional</small>
              <textarea
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                rows={3}
                maxLength={1500}
                placeholder="La pregunta con la que quieres abrir el chat"
              />
            </label>
            <button type="submit" className="studio-primary">
              {busy ? 'Creando proyecto…' : 'Crear proyecto'}
            </button>
          </fieldset>
          {error && <p role="alert">{error}</p>}
        </form>
        <div className="cb-new-art">
          <CabinaSleeve title={title.trim() || 'Nuevo proyecto'} identity="new" variant="cielo" />
          <Link href="/create" className="cb-inline-action">
            <MessageSquare size={16} /> Crear con un agente
          </Link>
        </div>
      </div>
    </section>
  );
}
