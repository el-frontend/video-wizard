'use client';

import { Download, Film } from 'lucide-react';
import { getAspectClass } from '../lib/aspect-ratios';
import { downloadSrt, downloadVtt } from '../lib/subtitle-export';
import { formatTimestamp } from '../lib/utils';
import type { AspectRatio, SubtitleSegment, SubtitleTemplate } from '../types';
import type { BrandKit } from '../types/brand-kit';
import { RemotionPreview } from './remotion-preview';
import { SubtitleTemplateSelector } from './subtitle-template-selector';

interface ClipCardProps {
  index: number;
  summary: string;
  viralScore: number;
  duration: number;
  sourceDurationMs?: number;
  videoUrl?: string;
  renderedVideoUrl?: string;
  subtitles?: SubtitleSegment[];
  template?: SubtitleTemplate;
  language?: string;
  aspectRatio?: AspectRatio;
  brandKit?: BrandKit;
  isLoading: boolean;
  isRendering?: boolean;
  error?: string;
  onOpenDesigner?: () => void;
  openingDesigner?: boolean;
  onEdit: () => void;
  onTemplateChange: (template: SubtitleTemplate) => void;
  onRenderFinal: () => void;
}

export function ClipCard({
  index,
  summary,
  viralScore,
  duration,
  sourceDurationMs,
  videoUrl,
  renderedVideoUrl,
  subtitles,
  template = 'viral',
  language = 'en',
  aspectRatio = '9:16',
  brandKit,
  isLoading,
  isRendering,
  error,
  onOpenDesigner,
  openingDesigner,
  onEdit,
  onTemplateChange,
  onRenderFinal,
}: ClipCardProps) {
  return (
    <article className="production-pane production-stack">
      <div className="production-between">
        <h3>Recorte {index + 1}</h3>
        <span className="production-tag">{viralScore}/100</span>
      </div>
      <div className="production-between">
        <span className="production-time">{formatTimestamp(duration)}</span>
        {renderedVideoUrl && <span className="production-tag">Exportado</span>}
      </div>
      {isLoading ? (
        <p className="production-callout" role="status">
          Recortando el vídeo…
        </p>
      ) : error ? (
        <p className="production-alert" role="alert">
          {error}
        </p>
      ) : (
        videoUrl && (
          <div className="production-player">
            <div
              className={'production-player-inner ' + getAspectClass(aspectRatio)}
              data-ratio={aspectRatio}
            >
              {subtitles && sourceDurationMs !== undefined ? (
                <RemotionPreview
                  videoUrl={videoUrl}
                  sourceDurationMs={sourceDurationMs}
                  subtitles={subtitles}
                  template={template}
                  language={language}
                  brandKit={brandKit}
                  aspectRatio={aspectRatio}
                />
              ) : (
                <video src={videoUrl} controls playsInline aria-label={'Recorte ' + (index + 1)} />
              )}
            </div>
          </div>
        )
      )}
      <p>{summary}</p>
      {videoUrl && !!subtitles?.length && (
        <>
          <SubtitleTemplateSelector value={template} onValueChange={onTemplateChange} />
          <div className="production-between">
            <span className="production-note">{subtitles.length} subtítulos</span>
            <div className="production-actions">
              <button
                className="production-link"
                onClick={() => downloadSrt(subtitles, 'clip-' + (index + 1))}
              >
                SRT
              </button>
              <button
                className="production-link"
                onClick={() => downloadVtt(subtitles, 'clip-' + (index + 1))}
              >
                VTT
              </button>
            </div>
          </div>
        </>
      )}
      {videoUrl && (
        <div className="production-actions">
          <button
            className="production-secondary"
            disabled={sourceDurationMs === undefined || isRendering}
            onClick={onEdit}
          >
            Editar
          </button>
          <button className="production-action" disabled={isRendering} onClick={onRenderFinal}>
            <Film aria-hidden="true" />
            {isRendering
              ? 'Exportando…'
              : renderedVideoUrl
                ? 'Volver a exportar'
                : 'Exportar vídeo'}
          </button>
          {onOpenDesigner && (
            <button
              className="production-secondary"
              disabled={openingDesigner}
              onClick={onOpenDesigner}
            >
              Abrir en el Diseñador
            </button>
          )}
          {renderedVideoUrl && (
            <a href={renderedVideoUrl} download className="production-link">
              <Download aria-hidden="true" />
              Descargar vídeo
            </a>
          )}
        </div>
      )}
    </article>
  );
}
