import type { CSSProperties } from 'react';
import Image from 'next/image';

const artwork = {
  coral: 'astronaut',
  cielo: 'earth',
  mostaza: 'control',
  tinta: 'print',
} as const;

type Variant = keyof typeof artwork;
const variants: Variant[] = ['coral', 'cielo', 'mostaza', 'tinta'];

function palette(identity?: string): Variant {
  if (!identity) return 'coral';
  let hash = 0;
  for (const letter of identity) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return variants[hash % variants.length]!;
}

export function CabinaSleeve({
  title,
  identity,
  coverAssetId,
  variant = palette(identity),
  compact = false,
  caption = 'Composición / Video Wizard',
  credit = coverAssetId ? 'Imagen del proyecto' : 'Archivo de imagen / NASA',
  priority = false,
}: {
  title: string;
  identity?: string;
  coverAssetId?: string;
  variant?: Variant;
  compact?: boolean;
  caption?: string;
  credit?: string;
  priority?: boolean;
}) {
  const words = title.trim().split(/\s+/);
  const split = Math.ceil(words.length / 2);
  const lines = [words.slice(0, split).join(' '), words.slice(split).join(' ')].filter(Boolean);
  const width = Math.max(...lines.map((line) => Math.min(18, line.length)));
  const size = Math.min(18, 80 / Math.max(4, width));
  return (
    <div
      className={'cb-sleeve cb-sleeve-' + variant + (compact ? ' cb-sleeve-compact' : '')}
      role="img"
      aria-label={'Portada de ' + title}
      style={{ '--sleeve-type-size': size + 'cqw' } as CSSProperties}
    >
      <div className="cb-sleeve-eye">
        <Image
          src={
            coverAssetId
              ? '/api/studio/assets/' + encodeURIComponent(coverAssetId)
              : '/cabina/' + artwork[variant] + '.webp'
          }
          alt=""
          fill
          unoptimized={Boolean(coverAssetId)}
          sizes={compact ? '(max-width: 640px) 42vw, 24vw' : '(max-width: 660px) 80vw, 36vw'}
          priority={priority}
        />
      </div>
      <span className="cb-sleeve-caption">{caption}</span>
      <div className="cb-sleeve-type" aria-hidden="true">
        {lines.map((line, index) => (
          <span key={index}>
            {line}
            {index === lines.length - 1 && !/[.!?]$/.test(line) && '.'}
          </span>
        ))}
      </div>
      <span className="cb-sleeve-credit">{credit}</span>
    </div>
  );
}
