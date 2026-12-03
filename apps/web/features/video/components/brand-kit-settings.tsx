'use client';

import { useId, useState } from 'react';
import type { BrandKit, LogoPosition } from '../types/brand-kit';
import { DEFAULT_FONT_OPTIONS } from '../types/brand-kit';
import { MediaFileInput } from './media-file-input';

const positions: Record<LogoPosition, string> = {
  'top-left': 'Arriba a la izquierda',
  'top-right': 'Arriba a la derecha',
  'bottom-left': 'Abajo a la izquierda',
  'bottom-right': 'Abajo a la derecha',
};
const colors = {
  primaryColor: 'Color principal',
  secondaryColor: 'Color secundario',
  textColor: 'Color de texto',
  backgroundColor: 'Color de fondo',
} as const;

export function BrandKitSettings({
  brandKit,
  onBrandKitChange,
  onUploadLogo,
  disabled = false,
}: {
  brandKit: BrandKit | null;
  onBrandKitChange: (kit: BrandKit | null) => void;
  onUploadLogo: (file: File) => Promise<void>;
  disabled?: boolean;
}) {
  const [uploading, setUploading] = useState(false),
    [error, setError] = useState('');
  const prefix = useId();
  function update<K extends keyof BrandKit>(key: K, value: BrandKit[K]) {
    onBrandKitChange({ logoPosition: 'top-right', logoScale: 1, ...brandKit, [key]: value });
  }
  async function upload(file: File) {
    setUploading(true);
    setError('');
    try {
      await onUploadLogo(file);
    } catch {
      setError('No se pudo importar el logo.');
    } finally {
      setUploading(false);
    }
  }
  return (
    <details className="production-detail">
      <summary>Kit de marca{brandKit && ' · Activo'}</summary>
      <fieldset className="production-stack mt-3" disabled={disabled}>
        <MediaFileInput
          label="Subir logo"
          accept="image/png,image/jpeg,image/webp"
          disabled={uploading}
          selection={uploading ? 'Subiendo…' : brandKit?.logoAssetId ? 'Logo importado' : undefined}
          onChange={(file) => {
            if (file) void upload(file);
          }}
        />
        {error && (
          <p className="production-alert" role="alert">
            {error}
          </p>
        )}
        {brandKit?.logoAssetId && (
          <button
            type="button"
            className="production-link"
            onClick={() => update('logoAssetId', undefined)}
          >
            Quitar logo
          </button>
        )}
        <label className="production-field">
          Posición del logo
          <select
            value={brandKit?.logoPosition ?? 'top-right'}
            onChange={(event) => update('logoPosition', event.target.value as LogoPosition)}
          >
            {Object.entries(positions).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="production-field">
          Escala del logo · {Math.round((brandKit?.logoScale ?? 1) * 100)}%
          <input
            type="range"
            min=".1"
            max="2"
            step=".1"
            value={brandKit?.logoScale ?? 1}
            onChange={(event) => update('logoScale', Number(event.target.value))}
          />
        </label>
        {(Object.keys(colors) as (keyof typeof colors)[]).map((key) => (
          <div key={key} className="production-field">
            <label htmlFor={prefix + key}>{colors[key]}</label>
            <div className="production-color-input">
              <input
                type="color"
                aria-label={'Seleccionar ' + colors[key].toLowerCase()}
                value={brandKit?.[key] ?? '#000000'}
                onChange={(event) => update(key, event.target.value)}
              />
              <input
                id={prefix + key}
                placeholder="#000000"
                maxLength={7}
                key={brandKit?.[key] ?? ''}
                defaultValue={brandKit?.[key] ?? ''}
                pattern="#[a-fA-F0-9]{6}"
                title="Código hexadecimal de seis caracteres, por ejemplo #427053"
                onBlur={(event) => {
                  if (event.currentTarget.reportValidity())
                    update(key, event.currentTarget.value || undefined);
                }}
              />
            </div>
          </div>
        ))}
        <label className="production-field">
          Tipografía
          <select
            value={brandKit?.fontFamily ?? ''}
            onChange={(event) => update('fontFamily', event.target.value || undefined)}
          >
            <option value="">Usar tipografía de la plantilla</option>
            {DEFAULT_FONT_OPTIONS.map((font) => (
              <option key={font.value} value={font.value}>
                {font.label}
              </option>
            ))}
          </select>
        </label>
        <div className="production-actions">
          <button
            type="button"
            className="production-secondary"
            onClick={() => onBrandKitChange({ logoPosition: 'top-right', logoScale: 1 })}
          >
            Restablecer
          </button>
          {brandKit && (
            <button
              className="production-link"
              type="button"
              onClick={() => onBrandKitChange(null)}
            >
              Quitar kit
            </button>
          )}
        </div>
      </fieldset>
    </details>
  );
}
