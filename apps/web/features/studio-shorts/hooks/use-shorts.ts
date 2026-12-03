'use client';
import { useEffect, useRef, useState } from 'react';
import type {
  AssetDescriptor,
  CaptionCue,
  EngineId,
  LibraryRef,
  ProjectRecord,
} from '@workspace/video-project';
import { registerSource, shortsRequest, transcribeSource } from '../lib/api';
import type { ShortRange } from '../lib/timing';
import { projectRequest } from '@/features/studio-projects/project-api';
import {
  batchKey,
  readBatch,
  readHandoff,
  clearHandoff,
  writeDraft,
  type ShortsHandoff,
} from '../lib/batch-draft';
import { notifyProjectSaved } from '@/features/studio-projects/project-api';

export function useShorts(ownerId?: string, sourceId?: string) {
  const [asset, setAsset] = useState<AssetDescriptor>(),
    [cues, setCues] = useState<CaptionCue[]>([]);
  const [transcribed, setTranscribed] = useState(false),
    [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const flight = useRef<AbortController | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [suggestions, setSuggestions] = useState<ShortsHandoff['ranges']>();
  const [storageFailed, setStorageFailed] = useState(false);
  useEffect(() => {
    if (ownerId) {
      const batch = readBatch(ownerId);
      const handoff = readHandoff(ownerId);
      if (batch) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- Browser storage becomes available after hydration and belongs to the mounted owner.
        setAsset(batch.asset);
        setCues(batch.cues);
        setTranscribed(batch.transcribed);
        setProjects(batch.projects);
      }
      const requested = handoff?.assetId ?? sourceId;
      if (requested && (handoff || requested !== batch?.asset.id)) {
        void run('Preparando video…', async (signal) => {
          const result = await projectRequest<AssetDescriptor>(
            '/api/studio/assets/' + encodeURIComponent(requested) + '/metadata',
            { signal }
          );
          if (!result.mediaType.startsWith('video/') || !result.durationMs)
            throw new Error('Selecciona un archivo de video con duración medida.');
          if (!signal.aborted) {
            setAsset(result);
            setCues(handoff?.cues ?? []);
            setTranscribed(!!handoff?.cues.length);
            setProjects([]);
            setSuggestions(handoff?.ranges);
            if (handoff) clearHandoff(ownerId);
          }
        });
      }
    }
    setLoaded(true);
    return () => {
      flight.current?.abort();
      flight.current = null;
    };
    // Restore for the mounted owner and source.
  }, [ownerId, sourceId]);
  useEffect(() => {
    if (loaded && ownerId && asset)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- The result of the browser storage write determines whether to show the recovery warning.
      setStorageFailed(
        !writeDraft(localStorage, batchKey(ownerId), { asset, cues, transcribed, projects })
      );
  }, [ownerId, loaded, asset, cues, transcribed, projects]);
  async function run(label: string, work: (signal: AbortSignal) => Promise<void>) {
    if (flight.current) return;
    const controller = new AbortController();
    flight.current = controller;
    setBusy(label);
    setError('');
    try {
      await work(controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudo completar la operación.');
    } finally {
      if (flight.current === controller) {
        flight.current = null;
        if (!controller.signal.aborted) setBusy('');
      }
    }
  }
  function selectSource(result: AssetDescriptor) {
    if (
      !result.mediaType.startsWith('video/') ||
      !result.durationMs ||
      (ownerId && result.ownerId !== ownerId)
    )
      throw new Error('Selecciona un archivo de vídeo con duración medida.');
    setAsset(result);
    setError('');
    setSuggestions(undefined);
    setCues([]);
    setTranscribed(false);
    setProjects([]);
  }
  function load(input: File | string | AssetDescriptor) {
    return run('Preparando video…', async (signal) => {
      const result =
        typeof input === 'string' || input instanceof File
          ? await registerSource(input, signal)
          : input;
      if (!signal.aborted) selectSource(result);
    });
  }
  function transcribe() {
    if (!asset?.hasAudio) return;
    return run('Transcribiendo audio…', async (signal) => {
      const result = await transcribeSource(asset.id, signal);
      if (!signal.aborted) {
        setCues(result.cues);
        setTranscribed(true);
      }
    });
  }
  function create(
    ranges: (ShortRange & {
      crop: { fit: 'cover' | 'contain'; focalPoint: { x: number; y: number } };
    })[],
    engine: EngineId,
    canvas: ProjectRecord['document']['canvas'],
    templateRef?: LibraryRef
  ) {
    if (!asset) return;
    return run('Creando proyectos…', async (signal) => {
      const created = await shortsRequest<ProjectRecord[]>(
        {
          action: 'create',
          input: {
            assetId: asset.id,
            sourceCaptions: cues,
            ranges,
            engine,
            canvas,
            templateRef,
          },
        },
        signal
      );
      if (!signal.aborted) {
        setProjects(created);
        if (created[0]) notifyProjectSaved(created[0].ownerId);
      }
    });
  }
  function reset() {
    if (flight.current) return;
    if (ownerId) {
      writeDraft(localStorage, batchKey(ownerId), undefined);
      if (asset) writeDraft(localStorage, batchKey(ownerId) + ':' + asset.id, undefined);
    }
    setAsset(undefined);
    setSuggestions(undefined);
    setStorageFailed(false);
    setCues([]);
    setTranscribed(false);
    setProjects([]);
    setError('');
  }
  return {
    asset,
    cues,
    transcribed,
    projects,
    busy,
    error,
    load,
    transcribe,
    create,
    reset,
    suggestions,
    storageFailed,
  };
}
