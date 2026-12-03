'use client';

import { authenticatedFetch, workspaceIdentity } from '@/lib/authenticated-fetch';
import { useState } from 'react';
import type { CaptionTemplate } from '@/remotion/types';
import type { AspectRatio } from '../lib/aspect-ratios';
import { isSourceDurationMs, type LegacySubtitleMs } from '../lib/legacy-timing';
import type { BrandKit } from '../types/brand-kit';
import { pollJobUntilDone } from '../lib/poll-job';
import { hasVideoSource, selectedVideo, type LibraryVideo } from '../lib/video-source';
import { validateVideoFile } from '../lib/utils';
import type { VideoInputMode } from '../types';

export type SubtitleGenerationStep =
  | 'idle'
  | 'uploading'
  | 'generating-subtitles'
  | 'editing'
  | 'rendering'
  | 'complete'
  | 'error';

export type { VideoInputMode } from '../types';

export interface SubtitleGenerationState {
  file: File | null;
  youtubeUrl: string;
  inputMode: VideoInputMode;
  libraryVideo: LibraryVideo | null;
  aspectRatio: AspectRatio;
  currentStep: SubtitleGenerationStep;
  sourceAssetId: string;
  transcriptionJobId: string;
  sourceDurationMs: number | null;
  subtitles: LegacySubtitleMs[];
  language: string;
  selectedTemplate: CaptionTemplate;
  renderedVideoUrl: string;
  renderJobId?: string;
  error: string;
  progress: string;
}

interface UseSubtitleGenerationOptions {
  onComplete?: (videoUrl: string) => void;
  onError?: (error: string) => void;
}

/**
 * Hook for managing subtitle generation workflow
 *
 * Handles upload, transcription, subtitle editing, and video rendering
 */
export function useSubtitleGeneration(options?: UseSubtitleGenerationOptions) {
  const [state, setState] = useState<SubtitleGenerationState>({
    file: null,
    youtubeUrl: '',
    inputMode: 'file',
    libraryVideo: null,
    aspectRatio: '9:16' as AspectRatio,
    currentStep: 'idle',
    sourceAssetId: '',
    transcriptionJobId: '',
    sourceDurationMs: null,
    subtitles: [],
    language: 'auto',
    selectedTemplate: 'viral',
    renderedVideoUrl: '',
    error: '',
    progress: '',
  });

  const setFile = (file: File | null) => {
    if (!file) {
      setState((prev) => ({ ...prev, file: null, error: '' }));
      return;
    }

    const validation = validateVideoFile(file);
    if (!validation.valid) {
      setState((prev) => ({ ...prev, file: null, error: validation.error || '' }));
      return;
    }

    setState((prev) => ({ ...prev, file, error: '' }));
  };

  const setYoutubeUrl = (youtubeUrl: string) => {
    setState((prev) => ({ ...prev, youtubeUrl, error: '' }));
  };

  const setLibraryVideo = (libraryVideo: LibraryVideo | null) => {
    setState((prev) => ({ ...prev, libraryVideo, error: '' }));
  };

  const setInputMode = (inputMode: VideoInputMode) => {
    setState((prev) => ({ ...prev, inputMode, error: '' }));
  };

  const setAspectRatio = (aspectRatio: AspectRatio) => {
    setState((prev) => ({ ...prev, aspectRatio }));
  };

  const setLanguage = (language: string) => {
    setState((prev) => ({ ...prev, language }));
  };

  const setTemplate = (template: CaptionTemplate) => {
    setState((prev) => ({ ...prev, selectedTemplate: template }));
  };

  const updateSubtitles = (subtitles: LegacySubtitleMs[]) => {
    setState((prev) => ({ ...prev, subtitles }));
  };

  const updateState = (updates: Partial<SubtitleGenerationState>) => {
    setState((prev) => ({ ...prev, ...updates }));
  };

  const resetState = () => {
    setState({
      file: null,
      youtubeUrl: '',
      inputMode: 'file',
      libraryVideo: null,
      aspectRatio: '9:16' as AspectRatio,
      currentStep: 'idle',
      sourceAssetId: '',
      transcriptionJobId: '',
      sourceDurationMs: null,
      subtitles: [],
      language: 'auto',
      selectedTemplate: 'viral',
      renderedVideoUrl: '',
      error: '',
      progress: '',
    });
  };

  /**
   * Upload video (or download from YouTube) and generate subtitles
   */
  const generateSubtitles = async () => {
    const operation = workspaceIdentity();
    if (!hasVideoSource(state)) return;

    try {
      // Step 1: Get video to server (upload or YouTube download)
      updateState({
        currentStep: 'uploading',
        progress: 'Preparando el vídeo de origen…',
        error: '',
      });

      const asset = await selectedVideo(state, operation.signal);

      operation.signal.throwIfAborted();
      updateState({
        sourceAssetId: asset.id,
        sourceDurationMs: null,
        progress: `Vídeo disponible · ${asset.name}`,
      });

      // Step 2: Generate subtitles
      updateState({
        currentStep: 'generating-subtitles',
        progress: 'Generando la transcripción…',
      });

      const subtitleResponse = await authenticatedFetch('/api/generate-subtitles', {
        method: 'POST',
        signal: operation.signal,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sourceAssetId: asset.id,
          language: state.language === 'auto' ? null : state.language,
        }),
      });

      if (!subtitleResponse.ok) {
        throw new Error('No se pudo encolar la transcripción.');
      }

      const subtitleData = await subtitleResponse.json();

      if (!subtitleData.success || !subtitleData.data?.jobId) {
        throw new Error(subtitleData.message || 'No se pudo iniciar la transcripción.');
      }

      operation.signal.throwIfAborted();
      updateState({ transcriptionJobId: subtitleData.data.jobId });

      // Worker drains the queue; poll the job until it finishes.
      const finished = await pollJobUntilDone(subtitleData.data.jobId, operation, (job) => {
        if (job.status === 'queued' || job.status === 'pending') {
          updateState({ progress: 'Esperando en la cola…' });
        } else if (job.status === 'processing') {
          updateState({ progress: 'Transcribiendo el audio…' });
        }
      });

      operation.signal.throwIfAborted();
      if (finished.status === 'failed') {
        throw new Error(finished.errorMessage || 'No se pudo transcribir el audio.');
      }

      const result = finished.resultData as {
        subtitles?: LegacySubtitleMs[];
        sourceDurationMs?: number;
        language?: string;
        totalSegments?: number;
      } | null;

      if (!result?.subtitles) {
        throw new Error('La transcripción terminó sin devolver subtítulos.');
      }
      if (!isSourceDurationMs(result.sourceDurationMs)) {
        throw new Error('La transcripción terminó sin devolver la duración del video de origen');
      }

      updateState({
        transcriptionJobId: subtitleData.data.jobId,
        subtitles: result.subtitles,
        sourceDurationMs: result.sourceDurationMs,
        language: result.language ?? state.language,
        currentStep: 'editing',
        progress: `${result.totalSegments ?? result.subtitles.length} segmentos transcritos`,
      });
    } catch (err) {
      console.error('Subtitle generation error:', err);
      const errorMessage =
        err instanceof Error ? err.message : 'No se pudo completar la operación.';
      updateState({
        error: errorMessage,
        currentStep: 'error',
      });
      options?.onError?.(errorMessage);
    }
  };

  /**
   * Enqueue a render job and poll the user's job row until it finishes.
   *
   * The render itself runs in the worker process (`pnpm --filter web
   * worker`); this hook only kicks it off and watches the resulting
   * `jobs` row via `GET /api/jobs/:id`.
   */
  const renderVideo = async (brandKit?: BrandKit) => {
    const operation = workspaceIdentity();
    if (!state.sourceAssetId || state.sourceDurationMs === null) {
      updateState({
        error: 'No hay un video de origen disponible',
        currentStep: 'error',
      });
      return;
    }

    try {
      updateState({
        currentStep: 'rendering',
        progress: 'Enviando el vídeo a la cola de exportación…',
        error: '',
      });

      const renderResponse = await authenticatedFetch('/api/render-video-subtitles', {
        method: 'POST',
        signal: operation.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: state.transcriptionJobId,
          sourceDurationMs: state.sourceDurationMs,
          subtitles: state.subtitles,
          template: state.selectedTemplate,
          language: state.language,
          aspectRatio: state.aspectRatio,
          brandKit,
        }),
      });

      if (!renderResponse.ok) {
        throw new Error('No se pudo encolar la exportación.');
      }

      const renderData = await renderResponse.json();

      if (!renderData.success || !renderData.data?.jobId) {
        throw new Error(renderData.message || 'No se pudo iniciar la exportación.');
      }

      const jobId: string = renderData.data.jobId;
      operation.signal.throwIfAborted();
      updateState({ renderJobId: jobId });

      const finished = await pollJobUntilDone(jobId, operation, (job) => {
        if (job.status === 'queued' || job.status === 'pending') {
          updateState({ progress: 'Esperando en la cola…' });
        } else if (job.status === 'processing') {
          const pct = typeof job.progress === 'number' ? job.progress : 0;
          updateState({ progress: `Exportando el vídeo… ${pct}%` });
        }
      });

      operation.signal.throwIfAborted();
      if (finished.status === 'failed') {
        throw new Error(finished.errorMessage || 'No se pudo exportar el vídeo.');
      }

      const videoUrl = (finished.resultData as { videoUrl?: string } | null)?.videoUrl ?? '';

      if (!videoUrl) {
        throw new Error('La exportación terminó sin devolver el vídeo.');
      }

      updateState({
        renderedVideoUrl: videoUrl,
        renderJobId: jobId,
        currentStep: 'complete',
        progress: 'Vídeo exportado.',
      });

      options?.onComplete?.(videoUrl);
    } catch (err) {
      console.error('Render error:', err);
      const errorMessage =
        err instanceof Error ? err.message : 'No se pudo completar la operación.';
      updateState({
        error: errorMessage,
        currentStep: operation.signal.aborted ? 'error' : 'editing',
      });
      options?.onError?.(errorMessage);
    }
  };

  return {
    ...state,
    setFile,
    setYoutubeUrl,
    setInputMode,
    setLibraryVideo,
    setAspectRatio,
    setLanguage,
    setTemplate,
    updateSubtitles,
    generateSubtitles,
    renderVideo,
    resetState,
  };
}
