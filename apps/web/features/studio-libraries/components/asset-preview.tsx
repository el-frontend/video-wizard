'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { AssetDescriptor } from '@workspace/video-project';

export function AssetPreview({ asset }: { asset: AssetDescriptor }) {
  const [failed, setFailed] = useState(false);
  const src = '/api/studio/assets/' + encodeURIComponent(asset.id);
  const kind = asset.mediaType.split('/')[0];
  const onError = () => setFailed(true);
  if (failed) {
    return (
      <p role="alert">
        El navegador no pudo mostrar este archivo.{' '}
        <a href={src} download={asset.name}>
          Descargar archivo
        </a>
      </p>
    );
  }
  if (kind === 'image')
    return (
      <Image
        unoptimized
        src={src}
        alt={asset.name}
        width={asset.width || 640}
        height={asset.height || 360}
        className="max-h-[60vh] w-auto max-w-full object-contain"
        onError={onError}
      />
    );
  if (kind === 'video')
    return (
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        aria-label={asset.name}
        className="max-h-[60vh] w-full"
        onError={onError}
      />
    );
  if (kind === 'audio')
    return (
      <audio
        src={src}
        controls
        preload="metadata"
        aria-label={asset.name}
        className="w-full"
        onError={onError}
      />
    );
  return null;
}
