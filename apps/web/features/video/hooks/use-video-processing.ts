'use client';

import { authenticatedFetch, workspaceIdentity } from '@/lib/authenticated-fetch';
import type { ContentAnalysis } from '@/lib/types/content-intelligence';
import { useState } from 'react';
import { formatTranscriptForAI, validateVideoFile } from '../lib/utils';
import { transcribeSource } from '@/features/studio-shorts/lib/api';
import { toLegacySeconds } from '@/features/studio-shorts/lib/timing';
import { hasVideoSource, selectedVideo, type LibraryVideo } from '../lib/video-source';
import type {
  AspectRatio,
  TranscriptionResult,
  VideoInputMode,
  VideoProcessingState,
} from '../types';

interface UseVideoProcessingOptions {
  onComplete?: (
    analysis: ContentAnalysis,
    sourceAssetId: string,
    transcription: TranscriptionResult
  ) => void;
  onError?: (error: string) => void;
}

/**
 * Hook for managing video processing workflow
 *
 * Handles upload, transcription, and AI analysis
 */
export function useVideoProcessing(options?: UseVideoProcessingOptions) {
  const [state, setState] = useState<VideoProcessingState>({
    file: null,
    youtubeUrl: '',
    inputMode: 'file',
    libraryVideo: null,
    aspectRatio: '9:16' as AspectRatio,
    currentStep: 'idle',
    sourceAssetId: '',
    transcription: null,
    analysis: null,
    language: 'en',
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

  const updateState = (updates: Partial<VideoProcessingState>) => {
    setState((prev) => ({ ...prev, ...updates }));
  };

  const setAspectRatio = (aspectRatio: AspectRatio) => {
    setState((prev) => ({ ...prev, aspectRatio }));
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
      transcription: null,
      analysis: null,
      language: 'en',
      error: '',
      progress: '',
    });
  };

  const processVideo = async () => {
    if (!hasVideoSource(state)) return;

    const operation = workspaceIdentity();
    try {
      operation.signal.throwIfAborted();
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
        currentStep: 'transcribing',
        progress: 'Extrayendo el audio y transcribiendo el vídeo…',
      });
      const { cues, language } = await transcribeSource(asset.id, operation.signal);
      operation.signal.throwIfAborted();
      const transcriptionData: TranscriptionResult = {
        cues,
        language: language ?? 'en',
        segments: toLegacySeconds(cues),
        full_text: cues.map((c) => c.text).join(' '),
        segment_count: cues.length,
      };
      const detectedLanguage = transcriptionData.language || 'en';
      updateState({
        transcription: transcriptionData,
        language: detectedLanguage,
        progress: `Transcripción disponible · ${transcriptionData.segment_count} segmentos (${detectedLanguage.toUpperCase()})`,
      });

      // Step 3: Analyze with AI
      updateState({
        currentStep: 'analyzing',
        progress: 'Buscando momentos en la transcripción…',
      });

      const formattedTranscript = formatTranscriptForAI(transcriptionData.segments);

      const analysisResponse = await authenticatedFetch('/api/analyze-content', {
        signal: operation.signal,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transcript: formattedTranscript,
          language: detectedLanguage,
        }),
      });

      if (!analysisResponse.ok) {
        throw new Error('No se pudo completar el análisis.');
      }

      const analysisData = await analysisResponse.json();
      operation.signal.throwIfAborted();

      if (!analysisData.success || !analysisData.data) {
        throw new Error(analysisData.error || 'No se pudo analizar la transcripción.');
      }

      updateState({
        analysis: analysisData.data,
        currentStep: 'complete',
        progress: 'Análisis completado.',
      });

      options?.onComplete?.(analysisData.data, asset.id, transcriptionData);
    } catch (err) {
      console.error('Processing error:', err);
      const errorMessage = err instanceof Error ? err.message : 'No se pudo procesar el vídeo.';
      updateState({
        error: errorMessage,
        currentStep: 'error',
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
    processVideo,
    resetState,
  };
}
