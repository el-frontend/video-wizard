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
  VideoHowItWorks,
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
}: {
  ownerId: string;
  reviewOnly?: boolean;
}) {
  const router = useRouter();
  const [openingJob, setOpeningJob] = useState<string>();
  const [generatedClips, setGeneratedClips] = useState<GeneratedClip[]>([]);
  const [isGeneratingClips, setIsGeneratingClips] = useState(false);
  const [clipGenerationProgress, setClipGenerationProgress] = useState({ current: 0, total: 0 });
  const [editingClip, setEditingClip] = useState<GeneratedClip | null>(null);
  const { brandKit, previewBrandKit, setBrandKit, uploadLogo } = useBrandKit(ownerId);

  const {
    file,
    youtubeUrl,
    inputMode,
    aspectRatio,
    currentStep,
    sourceAssetId,
    transcription,
    analysis,
    language,
    error,
    progress,
    setFile,
    setYoutubeUrl,
    setInputMode,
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
          throw new Error('Failed to queue clip creation');
        }

        const clipQueued = await clipResponse.json();

        if (!clipQueued.success || !clipQueued.data?.jobId) {
          throw new Error(clipQueued.message || 'Clip creation queue failed');
        }

        const finishedClip = await pollJobUntilDone(clipQueued.data.jobId, operation);
        operation.signal.throwIfAborted();
        if (finishedClip.status === 'failed') {
          throw new Error(finishedClip.errorMessage || 'Clip creation failed');
        }

        const clipData = finishedClip.resultData as {
          output_url?: string;
          sourceDurationMs?: number | null;
        } | null;

        if (!clipData?.output_url) {
          throw new Error('Clip created but no output_url was returned');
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
                  error: err instanceof Error ? err.message : 'Generation failed',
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
      // Update the clip with new subtitles and template
      // Preview will update instantly via Remotion Player
      setGeneratedClips((prev) =>
        prev.map((c) =>
          c.index === editingClip.index
            ? {
                ...c,
                subtitles: editedSubtitles,
                clipCaptions: editedClipCues(
                  editedSubtitles,
                  Math.round(c.endTime * 1000) - Math.round(c.startTime * 1000)
                ),
                template,
              }
            : c
        )
      );

      // Close modal and show success message
      setEditingClip(null);
      toast.success('Subtitles updated! Preview will refresh automatically.');
      console.log('Clip updated (preview only, no server render)');
    } catch (error) {
      console.error('Failed to update subtitles:', error);
      toast.error('Failed to update subtitles');
      throw error; // Re-throw to let modal handle it
    }
  };

  /**
   * Render final video with Remotion server
   * This is when we actually call the Remotion server to create the final MP4
   */
  const handleRenderFinal = async (clip: GeneratedClip) => {
    if (!clip.jobId || !clip.subtitles) {
      toast.error('Cannot render: missing clip or subtitles');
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
        throw new Error('Failed to render video');
      }

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || 'Video render failed');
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

      toast.success('Video rendered successfully! You can now download it.');
    } catch (err) {
      console.error('Error rendering final video:', err);

      // Mark as not rendering and show error
      setGeneratedClips((prev) =>
        prev.map((c) => (c.index === clip.index ? { ...c, isRendering: false } : c))
      );

      toast.error(err instanceof Error ? err.message : 'Failed to render video');
    }
  };

  return (
    <div className="space-y-8">
      <VideoHeader />

      <VideoUploader
        file={file}
        youtubeUrl={youtubeUrl}
        inputMode={inputMode}
        currentStep={currentStep}
        onFileSelect={setFile}
        onYoutubeUrlChange={setYoutubeUrl}
        onInputModeChange={setInputMode}
        onProcess={processVideo}
        onReset={resetState}
        error={error}
      />

      {/* Aspect Ratio Selector & Brand Kit - visible before processing */}
      {(currentStep === 'idle' || currentStep === 'error') && (file || youtubeUrl) && (
        <div className="space-y-6">
          <div className="rounded-lg border border-border bg-card p-6 shadow-lg">
            <h3 className="text-lg font-semibold mb-2">Output Format</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Choose the aspect ratio for your clips
            </p>
            <AspectRatioSelector selected={aspectRatio} onChange={setAspectRatio} />
          </div>
          <div className="rounded-lg border border-border bg-card p-6 shadow-lg">
            <BrandKitSettings
              brandKit={brandKit}
              onBrandKitChange={setBrandKit}
              onUploadLogo={uploadLogo}
            />
          </div>
        </div>
      )}

      <ProcessingProgress currentStep={currentStep} progress={progress} error={error} />

      {transcription && currentStep !== 'idle' && currentStep !== 'complete' && (
        <TranscriptionResults transcription={transcription} />
      )}

      {analysis?.clips.length && transcription && sourceAssetId ? (
        <button
          type="button"
          className="edit-button"
          onClick={() => {
            const ranges = [...analysis.clips]
              .sort((a, b) => b.viral_score - a.viral_score)
              .slice(0, 5)
              .map((clip) => ({
                start: String(Math.round(clip.start_time * 1000)),
                end: String(Math.round(clip.end_time * 1000)),
              }));
            if (writeHandoff(ownerId, { assetId: sourceAssetId, cues: transcription.cues, ranges }))
              router.push('/shorts');
            else toast.error('No se pudo transferir el video a Shorts.');
          }}
        >
          Revisar fragmentos en Shorts
        </button>
      ) : null}

      {/* Show analysis summary after analysis completes */}
      {analysis &&
        currentStep === 'complete' &&
        generatedClips.length === 0 &&
        !isGeneratingClips && (
          <div className="rounded-lg border border-border bg-card p-6 shadow-lg">
            <h3 className="text-xl font-bold mb-2 text-foreground">🎉 Analysis Complete!</h3>
            <p className="text-muted-foreground mb-4">
              {reviewOnly
                ? `Encontramos ${analysis.clips.length} sugerencias. Revísalas en Shorts para elegir qué fragmentos crear.`
                : `Found ${analysis.clips.length} viral moments. Generating top 5 clips…`}
            </p>
          </div>
        )}

      {/* Generated Clips Grid */}
      {generatedClips.length > 0 && (
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold mb-2 text-foreground">
              {isGeneratingClips ? 'Generating Viral Clips...' : 'Your Viral Clips'}
            </h2>
            <p className="text-muted-foreground">
              {isGeneratingClips
                ? `Cropping videos (${clipGenerationProgress.current}/${clipGenerationProgress.total})...`
                : 'Preview your clips with real-time subtitle rendering. Edit subtitles and change templates, then click "Render Final" when ready.'}
            </p>
          </div>

          {/* Progress bar when generating */}
          {isGeneratingClips && (
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-foreground">
                  Clip {clipGenerationProgress.current} of {clipGenerationProgress.total}
                </span>
                <span className="text-sm text-muted-foreground">
                  {Math.round(
                    (clipGenerationProgress.current / clipGenerationProgress.total) * 100
                  )}
                  %
                </span>
              </div>
              <div className="w-full bg-muted rounded-full h-2">
                <div
                  className="bg-primary h-2 rounded-full transition-all duration-500"
                  style={{
                    width: `${(clipGenerationProgress.current / clipGenerationProgress.total) * 100}%`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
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
        </div>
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

      {currentStep === 'idle' && <VideoHowItWorks />}
    </div>
  );
}
