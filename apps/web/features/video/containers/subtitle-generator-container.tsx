'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Activity, ArrowUpRight, Download, Plus, Subtitles } from 'lucide-react';
import { ImportSource } from '@/features/studio-projects/components/import-source';
import { AspectRatioSelector } from '../components/aspect-ratio-selector';
import { BrandKitSettings } from '../components/brand-kit-settings';
import { RemotionPreview } from '../components/remotion-preview';
import { SubtitleEditor } from '../components/subtitle-editor';
import { TemplateSelector } from '../components/template-selector';
import { VideoHeader } from '../components/video-header';
import { VideoUploader } from '../components/video-uploader';
import { useBrandKit } from '../hooks/use-brand-kit';
import { useSubtitleGeneration } from '../hooks/use-subtitle-generation';
import { getAspectClass } from '../lib/aspect-ratios';
import { legacyMsToSeconds, secondsToLegacyMs } from '../lib/legacy-timing';
import { downloadSrt, downloadVtt } from '../lib/subtitle-export';
import { hasVideoSource } from '../lib/video-source';

const languages: Record<string, string> = {
  auto: 'Detectar automáticamente',
  en: 'Inglés',
  es: 'Español',
  fr: 'Francés',
  de: 'Alemán',
  it: 'Italiano',
  pt: 'Portugués',
  zh: 'Chino',
  ja: 'Japonés',
  ko: 'Coreano',
};

export function SubtitleGeneratorContainer({ ownerId }: { ownerId: string }) {
  const studio = useSubtitleGeneration();
  const { currentStep, sourceDurationMs, transcriptionJobId, renderJobId, aspectRatio } = studio;
  const subtitles = useMemo(() => legacyMsToSeconds(studio.subtitles), [studio.subtitles]);
  const { brandKit, previewBrandKit, setBrandKit, uploadLogo } = useBrandKit(ownerId);
  const editing = currentStep === 'editing';
  const preparing = currentStep === 'uploading' || currentStep === 'generating-subtitles';
  const selecting = currentStep === 'idle' || currentStep === 'error';
  const complete = currentStep === 'complete';
  const jobId = currentStep === 'rendering' || complete ? renderJobId : transcriptionJobId;
  const sourceName =
    studio.inputMode === 'library'
      ? studio.libraryVideo?.name
      : studio.inputMode === 'file'
        ? studio.file?.name
        : 'Vídeo de YouTube';
  return (
    <div className="cb-production">
      <VideoHeader
        title="Generador de subtítulos"
        description={
          editing || complete
            ? sourceName
            : 'Transcribe el audio, corrige los tiempos y prepara la pista de subtítulos.'
        }
      >
        {selecting && (
          <a className="production-secondary" href="#material">
            <Plus aria-hidden="true" />
            Importar material
          </a>
        )}
        {(editing || complete) && (
          <>
            <button
              type="button"
              className="production-secondary"
              onClick={() => downloadSrt(subtitles)}
            >
              <Download aria-hidden="true" />
              SRT
            </button>
            <button
              type="button"
              className="production-secondary"
              onClick={() => downloadVtt(subtitles)}
            >
              <Download aria-hidden="true" />
              VTT
            </button>
          </>
        )}
      </VideoHeader>
      {studio.error && (
        <p role="alert" className="production-alert mb-4">
          {studio.error}
        </p>
      )}
      {(selecting || preparing) && (
        <div className="production-split">
          <VideoUploader
            file={studio.file}
            youtubeUrl={studio.youtubeUrl}
            inputMode={studio.inputMode}
            libraryVideo={studio.libraryVideo}
            sourceAssetId={preparing ? studio.sourceAssetId : undefined}
            disabled={preparing}
            onFileSelect={studio.setFile}
            onYoutubeUrlChange={studio.setYoutubeUrl}
            onInputModeChange={studio.setInputMode}
            onLibraryVideoChange={studio.setLibraryVideo}
          />
          <section className="production-pane production-stack">
            <h2>{preparing ? 'Preparación del material' : 'Transcribir el audio'}</h2>
            {selecting ? (
              <>
                <label className="production-field">
                  Idioma del audio
                  <select
                    value={studio.language}
                    onChange={(event) => studio.setLanguage(event.target.value)}
                  >
                    {Object.entries(languages).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="production-note">
                  Whisper genera los segmentos con sus marcas de tiempo. Podrás revisar el texto
                  antes de exportar.
                </p>
                <button
                  type="button"
                  className="production-action"
                  disabled={!hasVideoSource(studio)}
                  onClick={() => void studio.generateSubtitles()}
                >
                  <Subtitles aria-hidden="true" />
                  Generar subtítulos
                </button>
              </>
            ) : (
              <p className="production-callout" role="status">
                {studio.progress}
              </p>
            )}
            {preparing && jobId && (
              <Link className="production-link" href={'/jobs/' + jobId}>
                <Activity aria-hidden="true" />
                Ver trabajo
              </Link>
            )}
            <details id="limpieza" className="production-detail">
              <summary>Silencios y muletillas</summary>
              <p className="production-note mt-2">
                Al terminar la transcripción, podrás ver los silencios entre frases, corregir
                muletillas y eliminar segmentos cortos.
              </p>
            </details>
          </section>
        </div>
      )}
      {editing && sourceDurationMs !== null && (
        <div className="production-split">
          <section className="production-stack">
            <div className="production-player">
              <div
                className={'production-player-inner ' + getAspectClass(aspectRatio)}
                data-ratio={aspectRatio}
              >
                <RemotionPreview
                  videoUrl={'/api/studio/assets/' + studio.sourceAssetId}
                  sourceDurationMs={sourceDurationMs}
                  subtitles={subtitles}
                  template={studio.selectedTemplate}
                  language={studio.language}
                  aspectRatio={aspectRatio}
                  brandKit={previewBrandKit}
                />
              </div>
            </div>
            <SubtitleEditor
              subtitles={subtitles}
              sourceDurationMs={sourceDurationMs}
              onSubtitlesChange={(next) => studio.updateSubtitles(secondsToLegacyMs(next))}
            />
          </section>
          <aside className="production-pane production-stack">
            <h2>Salida de vídeo</h2>
            <TemplateSelector
              selectedTemplate={studio.selectedTemplate}
              onTemplateChange={studio.setTemplate}
            />
            <AspectRatioSelector selected={aspectRatio} onChange={studio.setAspectRatio} />
            <BrandKitSettings
              brandKit={brandKit}
              onBrandKitChange={setBrandKit}
              onUploadLogo={uploadLogo}
            />
            <button
              type="button"
              className="production-action"
              onClick={() => void studio.renderVideo(brandKit ?? undefined)}
            >
              Exportar vídeo
            </button>
            {transcriptionJobId && (
              <Link className="production-link" href={'/editor/' + transcriptionJobId}>
                Abrir los subtítulos originales en el editor
                <ArrowUpRight aria-hidden="true" />
              </Link>
            )}
            <button type="button" className="production-secondary" onClick={studio.resetState}>
              Cambiar vídeo
            </button>
          </aside>
        </div>
      )}
      {currentStep === 'rendering' && (
        <section className="production-pane production-stack">
          <h2>Exportación en curso</h2>
          <p role="status">{studio.progress}</p>
          {jobId && (
            <Link className="production-link" href={'/jobs/' + jobId}>
              <Activity aria-hidden="true" />
              Ver trabajo
            </Link>
          )}
        </section>
      )}
      {complete && (
        <div className="production-split">
          <div className="production-monitor">
            <video
              src={studio.renderedVideoUrl}
              controls
              playsInline
              aria-label="Vídeo con subtítulos"
            />
          </div>
          <section className="production-pane production-stack">
            <h2>Vídeo terminado</h2>
            <a className="production-action" href={studio.renderedVideoUrl} download>
              <Download aria-hidden="true" />
              Descargar vídeo
            </a>
            {renderJobId && (
              <>
                <Link className="production-link" href={'/jobs/' + renderJobId}>
                  Ver entrega
                  <ArrowUpRight aria-hidden="true" />
                </Link>
                <ImportSource owner={ownerId} kind="legacy-job" sources={[renderJobId]} />
              </>
            )}
            <button type="button" className="production-secondary" onClick={studio.resetState}>
              Generar otros subtítulos
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
