'use client';

import Link from 'next/link';
import { useAssetPage } from '@/features/studio-libraries/hooks/use-library';

export function ProjectCoverPicker({
  selected,
  onChange,
}: {
  selected?: string;
  onChange: (assetId: string | null) => void;
}) {
  const images = useAssetPage('image');
  return (
    <div className="cb-cover-picker">
      <label>
        Portada del proyecto
        <select value={selected ?? ''} onChange={(event) => onChange(event.target.value || null)}>
          <option value="">Portada automática</option>
          {selected && !images.items.some((image) => image.id === selected) && (
            <option value={selected}>Imagen de esta revisión</option>
          )}
          {images.items.map((image) => (
            <option key={image.id} value={image.id}>
              {image.name}
            </option>
          ))}
        </select>
      </label>
      <div className="cb-between">
        <Link className="cb-quiet" href="/assets">
          Abrir biblioteca de recursos
        </Link>
        {images.cursor && (
          <button type="button" className="cb-quiet" disabled={images.busy} onClick={images.more}>
            Cargar más imágenes
          </button>
        )}
      </div>
      {images.busy && <small role="status">Cargando imágenes…</small>}
      {images.error && (
        <p role="alert">
          {images.error}{' '}
          <button type="button" className="cb-quiet" onClick={images.reload}>
            Reintentar
          </button>
        </p>
      )}
    </div>
  );
}
