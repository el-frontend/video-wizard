'use client';

import {
  previewRetirementTimeoutMs,
  registerPreviewRetirement,
} from '@/features/auth/lib/session-events';
import { authenticatedFetch } from '@/lib/authenticated-fetch';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  Diagnostic,
  PreviewHandle,
  ProjectDraft,
  TemplateOptions,
  TemplatePreviewDraft,
} from '@workspace/video-project';

interface Session {
  instance: string;
  origin: string;
  ticket: string;
  diagnostics?: Diagnostic[];
}
interface Props {
  projectId: string;
  revision: string;
  document?: ProjectDraft;
  proposalId?: string;
  savedSnapshot?: boolean;
  libraryPreviewUrl?: string;
  libraryTemplate?: TemplateOptions | TemplatePreviewDraft;
  frameMode?: 'poster' | 'monitor';
  onReady?: (handle: PreviewHandle | null) => void;
}
export function StudioProjectPreview({
  projectId,
  revision,
  document,
  onReady,
  proposalId,
  savedSnapshot,
  libraryPreviewUrl,
  libraryTemplate,
  frameMode,
}: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(onReady);
  useLayoutEffect(() => {
    ready.current = onReady;
  }, [onReady]);
  const [attempt, retry] = useState(0);
  const request = useMemo(
    () => ({
      projectId,
      revision,
      document,
      proposalId,
      savedSnapshot,
      libraryPreviewUrl,
      libraryTemplate,
      attempt,
    }),
    [
      projectId,
      revision,
      document,
      proposalId,
      savedSnapshot,
      libraryPreviewUrl,
      libraryTemplate,
      attempt,
    ]
  );
  const [response, setResponse] = useState<{
    request: typeof request;
    session?: Session;
    error?: string;
  }>();
  const [monitor, setMonitor] = useState<{ instance: string; error?: string }>();
  const current = response?.request === request ? response : undefined;
  const session = current?.session;
  const connected = monitor && monitor.instance === session?.instance ? monitor : undefined;
  const error = current?.error || connected?.error;
  useEffect(() => {
    const {
      projectId,
      revision,
      document,
      proposalId,
      libraryPreviewUrl,
      libraryTemplate,
      savedSnapshot,
    } = request;
    const controller = new AbortController();
    const instance = crypto.randomUUID();
    const base = '/api/studio/projects/' + encodeURIComponent(projectId);
    const url =
      libraryPreviewUrl ??
      base + (proposalId ? '/proposals/' + encodeURIComponent(proposalId) : '') + '/preview';
    void (async () => {
      try {
        const response = await authenticatedFetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            baseRevision: revision,
            document,
            instance,
            ...(libraryPreviewUrl && libraryTemplate && { template: libraryTemplate }),
            ...(savedSnapshot && { savedSnapshot: true }),
          }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(
            data.diagnostics?.[0]?.message || data.error || 'No se pudo abrir la vista previa.'
          );
        if (
          data.instance !== instance ||
          new URL(data.origin).origin !== data.origin ||
          data.origin === location.origin ||
          !/^https?:$/.test(new URL(data.origin).protocol)
        )
          throw new Error('El origen de vista previa no es válido.');
        if (!controller.signal.aborted) setResponse({ request, session: data });
      } catch (cause) {
        if (!controller.signal.aborted)
          setResponse({
            request,
            error: cause instanceof Error ? cause.message : 'No se pudo abrir la vista previa.',
          });
      }
    })();
    let retired: Promise<void> | undefined;
    const retire = () => {
      controller.abort();
      retired ??= authenticatedFetch(
        (libraryPreviewUrl ?? base + '/preview') + '?instance=' + instance,
        {
          method: 'DELETE',
          signal: AbortSignal.timeout(previewRetirementTimeoutMs),
          keepalive: true,
        }
      ).then(
        () => {},
        () => {}
      );
      return retired;
    };
    const unregister = registerPreviewRetirement(retire);
    return () => {
      unregister();
      void retire();
    };
  }, [request]);
  useLayoutEffect(() => {
    if (!session) return;
    const { instance, origin, ticket } = session;
    let nonce = '',
      time = 0;
    const waiting = setTimeout(() => {
      setMonitor({ instance, error: 'No se pudo conectar con el monitor de previsualización.' });
      ready.current?.(null);
    }, 20000);
    const listeners = new Set<(ms: number, acknowledgedCueStartMs?: number) => void>();
    function send(type: string, extra = {}) {
      frame.current?.contentWindow?.postMessage(
        { type, version: 1, instance, nonce, ...extra },
        origin
      );
    }
    const handle: PreviewHandle = {
      play: () => send('studio.play'),
      pause: () => send('studio.pause'),
      seek: (timeMs, boundary) => send('studio.seek', { timeMs, boundary }),
      getTimeMs: () => time,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    };
    const receive = (event: MessageEvent) => {
      if (
        event.source !== frame.current?.contentWindow ||
        event.origin !== origin ||
        event.data?.version !== 1 ||
        event.data?.instance !== instance
      )
        return;
      const msg = event.data;
      if (
        msg.type === 'studio.connecting' &&
        !nonce &&
        typeof msg.nonce === 'string' &&
        msg.nonce.length === 36
      ) {
        nonce = msg.nonce;
        send('studio.connect', { ticket });
        return;
      }
      if (!nonce || msg.nonce !== nonce) return;
      if (msg.type === 'studio.ready') {
        clearTimeout(waiting);
        setMonitor({ instance });
        ready.current?.(handle);
      }
      if (msg.type === 'studio.error') {
        clearTimeout(waiting);
        setMonitor({
          instance,
          error:
            msg.code === 'native-font'
              ? 'El navegador no pudo cargar la fuente. Vincula un archivo de fuente válido.'
              : 'La sesión de vista previa no está disponible.',
        });
        ready.current?.(null);
      }
      if (msg.type === 'studio.time' && Number.isSafeInteger(msg.timeMs) && msg.timeMs >= 0) {
        time = msg.timeMs;
        const cueStartMs =
          Number.isSafeInteger(msg.acknowledgedCueStartMs) && msg.acknowledgedCueStartMs >= 0
            ? msg.acknowledgedCueStartMs
            : undefined;
        listeners.forEach((listener) => listener(time, cueStartMs));
      }
    };
    window.addEventListener('message', receive);
    return () => {
      clearTimeout(waiting);
      window.removeEventListener('message', receive);
      listeners.clear();
      ready.current?.(null);
    };
  }, [session]);
  if (error)
    return (
      <div className="cb-preview-error">
        <p role="alert">{error}</p>
        {frameMode !== 'poster' && (
          <button type="button" onClick={() => retry((n) => n + 1)}>
            Reintentar vista previa
          </button>
        )}
      </div>
    );
  const omitted = session?.diagnostics?.filter(
    (d) => d.code === 'scene-no-frame' || d.code === 'cue-no-frame'
  );
  return session ? (
    <>
      {!connected && (
        <p className="cb-preview-wait" role="status">
          Conectando con el monitor…
        </p>
      )}
      {omitted?.map((d) => (
        <p role="status" key={JSON.stringify([d.sceneId, d.layerId, d.code])}>
          {d.message} ({d.sceneId})
        </p>
      ))}
      <iframe
        ref={frame}
        src={
          session.origin +
          '/studio/previews/' +
          encodeURIComponent(session.instance) +
          '/frame' +
          (frameMode ? '?controls=0' : '')
        }
        title="Vista previa del proyecto"
        tabIndex={frameMode === 'poster' ? -1 : undefined}
        sandbox="allow-scripts allow-same-origin"
        allow="autoplay"
        referrerPolicy="no-referrer"
        style={{ width: '100%', height: '100%', border: 0 }}
      />
    </>
  ) : (
    <p role="status">Preparando la vista previa…</p>
  );
}
