'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ArrowUpRight, File, Play, Plus, AudioLines } from 'lucide-react';
import type { AssetDescriptor } from '@workspace/video-project';
import { uploadEditorAsset } from '@/features/studio-designer/hooks/use-editor-dependencies';
import { timeLabel } from '@/features/studio-projects/project-labels';
import { useAssetPage } from '../hooks/use-library';
import { mediaNames } from '../catalog';
import { CollectionHeading } from './collection-heading';

function AssetThumbnail({ asset }: { asset: AssetDescriptor }) {
  const kind = asset.mediaType.split('/')[0];
  const src = '/api/studio/assets/' + encodeURIComponent(asset.id);
  return (
    <div aria-hidden="true" className={'cb-asset-thumb cb-thumb-' + kind}>
      {kind === 'image' ? (
        <Image unoptimized src={src} alt="" fill sizes="(max-width: 820px) 50vw, 33vw" />
      ) : kind === 'video' ? (
        <>
          <video muted playsInline preload="metadata" src={src + '#t=0.001'} />
          <i>
            <Play size={18} />
          </i>
        </>
      ) : kind === 'font' ? (
        <b>Aa</b>
      ) : kind === 'audio' ? (
        <AudioLines strokeWidth={1} size={65} />
      ) : (
        <File size={50} />
      )}
    </div>
  );
}

export function AssetBrowser({ initialMedia = '' }: { initialMedia?: string }) {
  const [media, setMedia] = useState(initialMedia);
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const upload = useRef<AbortController | null>(null);
  const page = useAssetPage(media || undefined);
  const router = useRouter();
  useEffect(() => () => upload.current?.abort(), []);
  const matches = page.items.filter((a) =>
    a.name.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es'))
  );

  async function onUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || upload.current) return;
    const controller = new AbortController();
    upload.current = controller;
    setUploading(true);
    setError('');
    try {
      const saved = await uploadEditorAsset(file, controller.signal);
      if (!controller.signal.aborted) {
        page.reload();
        router.push('/assets/' + encodeURIComponent(saved.id));
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudo subir el archivo.');
    } finally {
      upload.current = null;
      if (!controller.signal.aborted) setUploading(false);
    }
  }

  return (
    <section lang="es" className="studio-workspace cb-collection">
      <CollectionHeading title="Recursos" description="Imágenes, vídeos y sonido del estudio.">
        <Link className="studio-secondary" href="/herramientas/voz">
          <AudioLines size={16} aria-hidden="true" /> Generar voz
        </Link>
        <label className="studio-primary cb-file-button">
          <Plus size={16} /> {uploading ? 'Subiendo archivo…' : 'Subir archivo'}
          <input
            type="file"
            disabled={uploading}
            accept="image/*,audio/*,video/*,.woff2,.woff,.ttf,.otf,.json"
            onChange={onUpload}
          />
        </label>
      </CollectionHeading>
      <div className="cb-collection-filters">
        <label className="cb-search">
          Buscar recurso
          <input
            value={query}
            type="search"
            placeholder="Nombre del archivo"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="cb-switch-bank" role="group" aria-label="Tipo de recurso">
          {Object.entries({ '': 'Todos', ...mediaNames }).map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={media === value}
              onClick={() => setMedia(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {(error || page.error) && (
        <p role="alert">
          {error || page.error}{' '}
          {page.error && (
            <button
              type="button"
              className="cb-inline-link"
              disabled={page.busy}
              onClick={page.reload}
            >
              Reintentar
            </button>
          )}
        </p>
      )}
      {uploading && <p role="status">Guardando el archivo en tu biblioteca…</p>}
      {matches.length > 0 && (
        <ul className="cb-catalog-grid">
          {matches.map((a) => (
            <li key={a.id}>
              <Link
                className="cb-catalog-card"
                href={'/assets/' + encodeURIComponent(a.id)}
                aria-label={'Vista previa de ' + a.name}
              >
                <AssetThumbnail asset={a} />
                <span className="cb-card-title">
                  <strong>{a.name}</strong>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </span>
                <small>
                  {mediaNames[a.mediaType.split('/')[0]!] ?? 'Archivo'} ·{' '}
                  {a.durationMs
                    ? timeLabel(a.durationMs)
                    : a.width && a.height
                      ? a.width + ' × ' + a.height
                      : a.mediaType}
                </small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {page.busy && (
        <p role="status" className="cb-fine">
          Cargando recursos…
        </p>
      )}
      {!matches.length && !page.busy && !page.error && (
        <div className="cb-collection-empty">
          <h2>{query || media ? 'Sin coincidencias' : 'Tu archivo está vacío'}</h2>
          {query || media ? (
            <button
              className="cb-inline-link"
              type="button"
              onClick={() => {
                setMedia('');
                setQuery('');
              }}
            >
              Quitar filtros
            </button>
          ) : (
            <p>Sube una imagen, un vídeo, un audio o una fuente para usarlo en tus proyectos.</p>
          )}
        </div>
      )}
      {page.cursor && (
        <button
          type="button"
          className="studio-secondary cb-more"
          disabled={page.busy}
          onClick={page.more}
        >
          Cargar más recursos
        </button>
      )}
    </section>
  );
}
