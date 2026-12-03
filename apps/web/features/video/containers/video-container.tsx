'use client';

import { authenticatedFetch, workspaceIdentity } from '@/lib/authenticated-fetch';
import type { GeneratedClip, SubtitleSegment, SubtitleTemplate } from '@/features/video';
import {
  AspectRatioSelector,
  BrandKitSettings,
  ClipCard,
  ClipEditModal,
  ProcessingProgress,
  TranscriptionResults,
  useVideoProcessing,
  VideoHeader,
  VideoUploader,
} from '@/features/video';
import { useBrandKit } from '@/features/video/hooks/use-brand-kit';
import { pollJobUntilDone } from '@/features/video/lib/poll-job';
import {
  sliceCaptions,
  editedClipCues,
  toLegacySeconds,
} from '@/features/studio-shorts/lib/timing';
import { writeHandoff } from '@/features/studio-shorts/lib/batch-draft';
import { openClipJob } from '@/features/studio-shorts/lib/api';
import { getDimensions } from '../lib/aspect-ratios';
import { hasVideoSource, selectedVideo } from '../lib/video-source';
import Link from 'next/link';
import { ArrowUpRight, Film, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

/**
 * Video Container Component
 *
 * NEW WORKFLOW:
 * 1. Upload video → Extract subtitles → AI analysis
 * 2. Generate MAX 5 clips (CROP ONLY, no Remotion render)
 * 3. Show Remotion Player preview with instant client-side rendering
 * 4. User can:
 *    - Change template style (updates preview instantly)
 *    - Edit subtitles (updates preview instantly)
 * 5. When ready, click "Render Final" → sends to Remotion server for final render
 */
export function VideoContainer({
  ownerId,
  reviewOnly = false,
  analysisAvailable = true,
}: {
  ownerId: string;
  reviewOnly?: boolean;
  analysisAvailable?: boolean;
}) {
  const router = useRouter();
  const [openingJob, setOpeningJob] = useState<string>();
  const [preparingShorts, setPreparingShorts] = useState(false);
  const [generatedClips, setGeneratedClips] = useState<GeneratedClip[]>([]);
  const [isGeneratingClips, setIsGeneratingClips] = useState(false);
  const [clipGenerationProgress, setClipGenerationProgress] = useState({ current: 0, total: 0 });
  const [editingClip, setEditingClip] = useState<GeneratedClip | null>(null);
  const { brandKit, previewBrandKit, setBrandKit, uploadLogo } = useBrandKit(ownerId);

  const {
    file,
    youtubeUrl,
    inputMode,
    libraryVideo,
    aspectRatio,
    currentStep,
    sourceAssetId,
    transcription,
    analysis,
    error,
    progress,
    setFile,
    setYoutubeUrl,
    setInputMode,
    setLibraryVideo,
    setAspectRatio,
    processVideo,
    resetState,
  } = useVideoProcessing({
    onComplete: (data, assetId, _transcription) => {
      console.log('Analysis completed:', data);
      if (!reviewOnly) void handleGenerateClips(data, assetId, _transcription);
    },
    onError: (err) => {
      console.error('Processing error:', err);
    },
  });

  /**
   * Generate clips - ONLY CROP, NO REMOTION RENDER
   * Max 5 clips, sorted by viral score
   */
  const handleGenerateClips = async (
    analysisData: typeof analysis,
    sourceAssetId: string,
    transcriptionData: typeof transcription
  ) => {
    console.log('handleGenerateClips called', {
      analysisData,
      sourceAssetId,
      transcriptionData,
    });

    if (!analysisData || !sourceAssetId || !transcriptionData) {
      console.error('Missing required data for clip generation', {
        hasAnalysis: !!analysisData,
        hasUploadedPath: !!sourceAssetId,
        hasTranscription: !!transcriptionData,
      });
      return;
    }

    const operation = workspaceIdentity();
    if (operation.ownerId !== ownerId || operation.signal.aborted) return;
    setIsGeneratingClips(true);

    // Take top 5 clips by viral score
    const topClips = [...analysisData.clips]
      .sort((a, b) => b.viral_score - a.viral_score)
      .slice(0, 5);

    console.log('Top clips to generate:', topClips);

    // Get detected language from transcription
    const detectedLanguage = transcriptionData.language || 'en';

    // Initialize all clips with loading state
    const initialClips: GeneratedClip[] = topClips.map((clip, index) => ({
      index,
      summary: clip.summary,
      viralScore: clip.viral_score,
      startTime: clip.start_time,
      endTime: clip.end_time,
      duration: clip.end_time - clip.start_time,
      template: 'viral', // Default template
      language: detectedLanguage, // Pass detected language
      aspectRatio, // Pass selected aspect ratio
      isLoading: true,
    }));

    setGeneratedClips(initialClips);
    setClipGenerationProgress({ current: 0, total: topClips.length });

    // Generate clips one by one (crop only)
    for (let i = 0; i < topClips.length; i++) {
      const clip = topClips[i];

      console.log(`Generating clip ${i + 1}/${topClips.length}`, clip);
      setClipGenerationProgress({ current: i + 1, total: topClips.length });

      try {
        // Step 1: Enqueue the vertical clip (CROP ONLY) and poll for it.
        operation.signal.throwIfAborted();
        const clipResponse = await authenticatedFetch('/api/create-clip', {
          signal: operation.signal,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sourceAssetId,
            startMs: Math.round(clip.start_time * 1000),
            endMs: Math.round(clip.end_time * 1000),
            crop_mode: 'dynamic',
            aspect_ratio: aspectRatio,
          }),
        });

        if (!clipResponse.ok) {
          throw new Error('No se pudo encolar el recorte.');
        }

        const clipQueued = await clipResponse.json();

        if (!clipQueued.success || !clipQueued.data?.jobId) {
          throw new Error(clipQueued.message || 'No se pudo iniciar el recorte.');
        }

        const finishedClip = await pollJobUntilDone(clipQueued.data.jobId, operation);
        operation.signal.throwIfAborted();
        if (finishedClip.status === 'failed') {
          throw new Error(finishedClip.errorMessage || 'No se pudo recortar el vídeo.');
        }

        const clipData = finishedClip.resultData as {
          output_url?: string;
          sourceDurationMs?: number | null;
        } | null;

        if (!clipData?.output_url) {
          throw new Error('El trabajo terminó sin devolver un vídeo.');
        }

        // Step 2: Filter and adjust subtitles from original transcription
        const clipCaptions = sliceCaptions(transcriptionData.cues, {
          startMs: Math.round(clip.start_time * 1000),
          endMs: Math.round(clip.end_time * 1000),
        });
        const clipSubtitles = toLegacySeconds(clipCaptions);

        console.log(`Clip ${i + 1} cropped successfully. Subtitles: ${clipSubtitles.length}`);

        // Update with cropped video (NO REMOTION RENDER YET)
        // The Remotion Player will handle preview rendering client-side
        setGeneratedClips((prev) =>
          prev.map((c, idx) =>
            idx === i
              ? {
                  ...c,
                  jobId: clipQueued.data.jobId,
                  clipCaptions,
                  videoUrl: clipData.output_url, // Cropped video without subtitles
                  sourceDurationMs: clipData.sourceDurationMs ?? undefined,
                  subtitles: clipSubtitles,
                  language: detectedLanguage, // Ensure language is set
                  isLoading: false,
                }
              : c
          )
        );
      } catch (err) {
        if (
          operation.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          setGeneratedClips((prev) =>
            prev.map((card) =>
              card.isLoading ? { ...card, isLoading: false, error: 'Generación cancelada.' } : card
            )
          );
          break;
        }
        console.error(`Error generating clip ${i + 1}:`, err);

        // Mark this clip as error
        setGeneratedClips((prev) =>
          prev.map((c, idx) =>
            idx === i
              ? {
                  ...c,
                  isLoading: false,
                  error: err instanceof Error ? err.message : 'No se pudo generar el recorte.',
                }
              : c
          )
        );
      }
    }

    setIsGeneratingClips(false);
    setClipGenerationProgress({ current: 0, total: 0 });
    console.log('All clips generated successfully (crop only)');
  };

  /**
   * Handle template change (updates preview instantly)
   */
  const handleTemplateChange = (clipIndex: number, template: SubtitleTemplate) => {
    setGeneratedClips((prev) => prev.map((c) => (c.index === clipIndex ? { ...c, template } : c)));
  };

  /**
   * Handle edit clip
   */
  const handleEditClip = (clip: GeneratedClip) => {
    setEditingClip(clip);
  };

  /**
   * Save edited subtitles and template (NO RENDER YET, just update state)
   */
  const handleSaveEdit = async (editedSubtitles: SubtitleSegment[], template: SubtitleTemplate) => {
    if (!editingClip) return;

    try {
      const clipCaptions = editedClipCues(
        editedSubtitles,
        Math.round(editingClip.endTime * 1000) - Math.round(editingClip.startTime * 1000)
      );
      setGeneratedClips((prev) =>
        prev.map((c) =>
          c.index === editingClip.index
            ? { ...c, subtitles: editedSubtitles, clipCaptions, template }
            : c
        )
      );
      setEditingClip(null);
      toast.success('Subtítulos actualizados.');
    } catch {
      toast.error('No se pudieron actualizar los subtítulos.');
    }
  };

  /**
   * Render final video with Remotion server
   * This is when we actually call the Remotion server to create the final MP4
   */
  const handleRenderFinal = async (clip: GeneratedClip) => {
    if (!clip.jobId || !clip.subtitles) {
      toast.error('Falta el vídeo o la pista de subtítulos.');
      return;
    }

    // Mark clip as rendering
    setGeneratedClips((prev) =>
      prev.map((c) => (c.index === clip.index ? { ...c, isRendering: true } : c))
    );

    try {
      console.log(`Rendering final video for clip ${clip.index + 1} with Remotion server...`);

      // Call Remotion server to render final video
      const operation = workspaceIdentity();
      const response = await authenticatedFetch('/api/render-with-subtitles', {
        signal: operation.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: clip.jobId,
          subtitles: clip.subtitles,
          sourceDurationMs: clip.sourceDurationMs,
          template: clip.template || 'viral',
          language: clip.language || 'en',
          aspectRatio: clip.aspectRatio || aspectRatio,
          brandKit: brandKit ?? undefined,
        }),
      });

      if (!response.ok) {
        throw new Error('No se pudo exportar el vídeo.');
      }

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || 'La exportación del vídeo falló.');
      }

      const finished = await pollJobUntilDone(result.data.jobId, operation);
      operation.signal.throwIfAborted();
      const videoUrl = (finished.resultData as { videoUrl?: string } | null)?.videoUrl;
      if (finished.status !== 'completed' || !videoUrl)
        throw new Error(finished.errorMessage || 'No se pudo exportar el video.');

      // Update the clip with rendered video URL
      setGeneratedClips((prev) =>
        prev.map((c) =>
          c.index === clip.index
            ? {
                ...c,
                renderedVideoUrl: videoUrl,
                isRendering: false,
              }
            : c
        )
      );

      toast.success('Vídeo exportado y listo para descargar.');
    } catch (err) {
      console.error('Error rendering final video:', err);

      // Mark as not rendering and show error
      setGeneratedClips((prev) =>
        prev.map((c) => (c.index === clip.index ? { ...c, isRendering: false } : c))
      );

      toast.error(err instanceof Error ? err.message : 'No se pudo exportar el vídeo.');
    }
  };

  const canSelect = currentStep === 'idle' || currentStep === 'error';
  const selection = { file, youtubeUrl, inputMode, libraryVideo };
  async function openManualCuts() {
    if (preparingShorts) return;
    if (!hasVideoSource(selection)) {
      router.push('/shorts');
      return;
    }
    const operation = workspaceIdentity();
    setPreparingShorts(true);
    try {
      const video = await selectedVideo(selection, operation.signal);
      operation.signal.throwIfAborted();
      router.push('/shorts?source=' + encodeURIComponent(video.id));
    } catch (cause) {
      if (!operation.signal.aborted)
        toast.error(cause instanceof Error ? cause.message : 'No se pudo preparar el vídeo.');
    } finally {
      setPreparingShorts(false);
    }
  }
  const reset = () => {
    resetState();
    setGeneratedClips([]);
    setEditingClip(null);
  };

  return (
    <div className="cb-production">
      <VideoHeader
        title="Análisis de vídeo"
        description="Revisa posibles cortes y envía los que te interesen a Shorts."
      >
        {canSelect ? (
          <a href="#material" className="production-secondary">
            <Plus aria-hidden="true" />
            Importar material
          </a>
        ) : (
          currentStep === 'complete' && (
            <button className="production-secondary" onClick={reset} disabled={isGeneratingClips}>
              Cambiar vídeo
            </button>
          )
        )}
      </VideoHeader>
      <div className="production-split">
        <div className="production-stack">
          <VideoUploader
            file={file}
            youtubeUrl={youtubeUrl}
            inputMode={inputMode}
            libraryVideo={libraryVideo}
            sourceAssetId={canSelect ? undefined : sourceAssetId}
            disabled={!canSelect || preparingShorts}
            onFileSelect={setFile}
            onYoutubeUrlChange={setYoutubeUrl}
            onInputModeChange={setInputMode}
            onLibraryVideoChange={setLibraryVideo}
          />
          <Link className="production-link" href="/assets">
            <Plus aria-hidden="true" />
            Añadir un archivo a Recursos
          </Link>
          {transcription && <TranscriptionResults transcription={transcription} />}
        </div>
        <section className="production-pane production-stack" aria-label="Análisis del material">
          <h2>{currentStep === 'complete' ? 'Momentos sugeridos' : 'Buscar momentos'}</h2>
          {canSelect && (
            <>
              <p className="production-note">
                El análisis usa la transcripción para localizar ganchos y sugerir intervalos de
                vídeo.
              </p>
              {analysisAvailable ? (
                <>
                  <AspectRatioSelector selected={aspectRatio} onChange={setAspectRatio} />
                  <BrandKitSettings
                    brandKit={brandKit}
                    onBrandKitChange={setBrandKit}
                    onUploadLogo={uploadLogo}
                  />
                </>
              ) : (
                <div className="production-callout">
                  El análisis automático requiere configurar OpenAI en este estudio. Puedes marcar
                  los cortes a mano en Shorts.
                </div>
              )}
              <button
                type="button"
                className="production-action"
                onClick={() => void processVideo()}
                disabled={!analysisAvailable || !hasVideoSource(selection)}
              >
                <Film aria-hidden="true" />
                Analizar vídeo
              </button>
              {!analysisAvailable && (
                <button
                  type="button"
                  className="production-link"
                  onClick={openManualCuts}
                  disabled={preparingShorts}
                >
                  {preparingShorts ? 'Preparando el vídeo…' : 'Marcar fragmentos en Shorts'}
                  <ArrowUpRight aria-hidden="true" />
                </button>
              )}
            </>
          )}
          <ProcessingProgress currentStep={currentStep} progress={progress} />
          {error && (
            <p role="alert" className="production-alert">
              {error}
            </p>
          )}
          {analysis && currentStep === 'complete' && (
            <>
              <p className="production-note">{analysis.analysis_summary}</p>
              <ul className="production-list">
                {analysis.clips.map((clip, index) => (
                  <li key={index}>
                    <span>
                      <small className="production-time">
                        {clip.start_time.toFixed(2)} – {clip.end_time.toFixed(2)} s
                      </small>
                      <br />
                      {clip.hook || clip.summary}
                    </span>
                    <span className="production-tag">{clip.viral_score}/100</span>
                  </li>
                ))}
              </ul>
              {!analysis.clips.length && (
                <p className="production-note">
                  El análisis no encontró fragmentos para este vídeo.
                </p>
              )}
            </>
          )}
          {analysis?.clips.length && transcription && sourceAssetId ? (
            <button
              type="button"
              className="production-action"
              onClick={() => {
                const ranges = [...analysis.clips]
                  .sort((a, b) => b.viral_score - a.viral_score)
                  .slice(0, 5)
                  .map((clip) => ({
                    start: String(Math.round(clip.start_time * 1000)),
                    end: String(Math.round(clip.end_time * 1000)),
                  }));
                if (
                  writeHandoff(ownerId, {
                    assetId: sourceAssetId,
                    cues: transcription.cues,
                    ranges,
                  })
                )
                  router.push('/shorts');
                else toast.error('No se pudo transferir el video a Shorts.');
              }}
            >
              Revisar fragmentos en Shorts
            </button>
          ) : null}
        </section>
      </div>

      {generatedClips.length > 0 && (
        <section className="production-stack production-section">
          <h2>{isGeneratingClips ? 'Preparando recortes…' : 'Recortes del vídeo'}</h2>
          {isGeneratingClips && (
            <div role="status" className="production-stack">
              <p className="production-note">
                Preparando el recorte {clipGenerationProgress.current} de{' '}
                {clipGenerationProgress.total}.
              </p>
              <progress
                className="production-meter"
                max={clipGenerationProgress.total}
                value={clipGenerationProgress.current}
                aria-label="Preparación de recortes"
              />
            </div>
          )}
          <div className="production-grid">
            {generatedClips.map((clip) => (
              <ClipCard
                key={clip.index}
                index={clip.index}
                summary={clip.summary}
                viralScore={clip.viralScore}
                duration={clip.duration}
                sourceDurationMs={clip.sourceDurationMs}
                videoUrl={clip.videoUrl}
                renderedVideoUrl={clip.renderedVideoUrl}
                subtitles={clip.subtitles}
                template={clip.template}
                language={clip.language}
                aspectRatio={clip.aspectRatio || aspectRatio}
                brandKit={previewBrandKit}
                isLoading={clip.isLoading}
                error={clip.error}
                isRendering={clip.isRendering}
                openingDesigner={!!openingJob}
                onOpenDesigner={
                  clip.jobId
                    ? async () => {
                        if (openingJob || !clip.jobId) return;
                        setOpeningJob(clip.jobId);
                        try {
                          const project = await openClipJob(
                            clip.jobId,
                            { ...getDimensions(clip.aspectRatio ?? aspectRatio), fps: 30 },
                            clip.clipCaptions ?? []
                          );
                          router.push('/designer/' + project.document.id);
                        } catch (cause) {
                          toast.error(
                            cause instanceof Error ? cause.message : 'No se pudo abrir el clip.'
                          );
                        } finally {
                          setOpeningJob(undefined);
                        }
                      }
                    : undefined
                }
                onEdit={() => handleEditClip(clip)}
                onTemplateChange={(template) => handleTemplateChange(clip.index, template)}
                onRenderFinal={() => handleRenderFinal(clip)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Edit Modal */}
      {editingClip?.videoUrl &&
        editingClip.subtitles &&
        editingClip.sourceDurationMs !== undefined && (
          <ClipEditModal
            open={!!editingClip}
            onClose={() => setEditingClip(null)}
            clipIndex={editingClip.index}
            clipSummary={editingClip.summary}
            videoUrl={editingClip.videoUrl}
            sourceDurationMs={editingClip.sourceDurationMs}
            subtitles={editingClip.subtitles}
            template={editingClip.template || 'viral'}
            aspectRatio={editingClip.aspectRatio || aspectRatio}
            brandKit={previewBrandKit}
            onSave={handleSaveEdit}
          />
        )}
    </div>
  );
}
