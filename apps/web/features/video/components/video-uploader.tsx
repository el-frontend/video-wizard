'use client';

import { Archive, Clapperboard, Link2, Upload } from 'lucide-react';
import { useCallback } from 'react';
import { useAssetPage } from '@/features/studio-libraries/hooks/use-library';
import type { LibraryVideo } from '../lib/video-source';
import { isYouTubeUrl } from '../lib/youtube';
import type { VideoInputMode } from '../types';
import { MediaFileInput } from './media-file-input';

interface VideoUploaderProps {
  file: File | null;
  youtubeUrl: string;
  inputMode: VideoInputMode;
  libraryVideo: LibraryVideo | null;
  onFileSelect: (file: File | null) => void;
  onYoutubeUrlChange: (url: string) => void;
  onInputModeChange: (mode: VideoInputMode) => void;
  onLibraryVideoChange: (source: LibraryVideo | null) => void;
  sourceAssetId?: string;
  disabled?: boolean;
}

function LibrarySelect({
  value,
  onChange,
}: {
  value: LibraryVideo | null;
  onChange: (source: LibraryVideo | null) => void;
}) {
  const page = useAssetPage('video');
  const options =
    value && !page.items.some((item) => item.id === value.id) ? [value, ...page.items] : page.items;
  return (
    <>
      <label className="production-field">
        Vídeo de la biblioteca
        <select
          value={value?.id ?? ''}
          onChange={(event) =>
            onChange(options.find((item) => item.id === event.target.value) ?? null)
          }
        >
          <option value="">
            {page.busy && !options.length ? 'Cargando vídeos…' : 'Elige un vídeo'}
          </option>
          {options.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {!page.busy && !page.error && !options.length && (
        <p className="production-note">
          Aún no hay vídeos en tus recursos. Puedes subir un archivo desde la pestaña Archivo.
        </p>
      )}
      {page.cursor && (
        <button type="button" className="production-link" onClick={page.more} disabled={page.busy}>
          Cargar más vídeos
        </button>
      )}
      {page.error && (
        <p role="alert" className="production-alert">
          {page.error}{' '}
          <button type="button" className="production-link" onClick={page.reload}>
            Reintentar
          </button>
        </p>
      )}
    </>
  );
}

export function VideoUploader({
  file,
  youtubeUrl,
  inputMode,
  libraryVideo,
  onFileSelect,
  onYoutubeUrlChange,
  onInputModeChange,
  onLibraryVideoChange,
  sourceAssetId,
  disabled = false,
}: VideoUploaderProps) {
  const assetId = inputMode === 'library' ? libraryVideo?.id : sourceAssetId;
  const hasLocalVideo = inputMode === 'file' && !!file;
  const localPreview = useCallback(
    (node: HTMLVideoElement | null) => {
      if (!node || !file) return;
      const url = URL.createObjectURL(file);
      node.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file]
  );
  return (
    <section className="production-stack" aria-label="Vídeo de origen">
      <div className="production-monitor">
        {hasLocalVideo ? (
          <video
            ref={localPreview}
            controls
            playsInline
            preload="metadata"
            aria-label="Vídeo de origen"
          />
        ) : assetId ? (
          <video
            src={'/api/studio/assets/' + encodeURIComponent(assetId)}
            controls
            playsInline
            preload="metadata"
            aria-label="Vídeo de origen"
          />
        ) : (
          <div className="production-monitor-idle">
            <Clapperboard aria-hidden="true" />
            <span>Monitor de origen</span>
          </div>
        )}
      </div>
      <fieldset id="material" className="production-stack production-source" disabled={disabled}>
        <legend className="sr-only">Seleccionar vídeo de origen</legend>
        <div className="cb-switch-bank" role="group" aria-label="Tipo de fuente">
          {(
            [
              { mode: 'library', label: 'Biblioteca', Icon: Archive },
              { mode: 'file', label: 'Archivo', Icon: Upload },
              { mode: 'youtube', label: 'YouTube', Icon: Link2 },
            ] as const
          ).map(({ mode, label, Icon }) => (
            <button
              key={mode}
              type="button"
              aria-pressed={inputMode === mode}
              onClick={() => onInputModeChange(mode)}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        {inputMode === 'file' && (
          <MediaFileInput
            label="Vídeo local"
            accept="video/*"
            selection={file?.name}
            onChange={onFileSelect}
          />
        )}
        {inputMode === 'youtube' && (
          <label className="production-field">
            URL de YouTube
            <input
              type="url"
              placeholder="https://www.youtube.com/watch?v=…"
              value={youtubeUrl}
              onChange={(event) => onYoutubeUrlChange(event.target.value)}
              aria-invalid={!!youtubeUrl && !isYouTubeUrl(youtubeUrl)}
            />
            {youtubeUrl && !isYouTubeUrl(youtubeUrl) && (
              <span className="production-note">Introduce un enlace válido de YouTube.</span>
            )}
          </label>
        )}
        {inputMode === 'library' && (
          <LibrarySelect value={libraryVideo} onChange={onLibraryVideoChange} />
        )}
      </fieldset>
    </section>
  );
}
