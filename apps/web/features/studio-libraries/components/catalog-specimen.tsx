import Image from 'next/image';
import type { CSSProperties } from 'react';
import type { JsonValue, LibraryEntry, LibraryKind } from '@workspace/video-project';
import { TemplatePreview } from './template-preview';
import { catalogs, type SpecimenDraft } from '../catalog';

function values(value: JsonValue | undefined) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function color(value: JsonValue | undefined, fallback: string) {
  return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback;
}

export function CatalogSpecimen({
  kind,
  entry,
  draft,
}: {
  kind: LibraryKind;
  entry?: LibraryEntry;
  draft?: SpecimenDraft;
}) {
  if (kind === 'template')
    return entry?.kind === 'template' ? (
      <TemplatePreview entry={entry} compact />
    ) : (
      <div className="cb-template-empty">Sin plantillas</div>
    );
  const name = draft?.name.trim() || entry?.name || catalogs[kind].name;
  const palette =
    entry?.kind === 'brand' ? entry.values : entry?.kind === 'style' ? entry.tokens : {};
  const colors = draft?.colors ?? values(palette.colors);
  const font = draft?.font ?? values(values(palette.typography).display).fontFamily;
  const fonts =
    draft?.fonts ?? (entry?.kind === 'style' || entry?.kind === 'brand' ? entry.fonts : undefined);
  const bound = fonts?.filter((binding) => binding.family === font) ?? [];
  // Each card can display a different account font with the same family name.
  const localFamily = bound.length
    ? 'cabina-' + bound.map((binding) => encodeURIComponent(binding.assetId)).join('-')
    : '';
  const variation = entry
    ? Array.from(entry.id).reduce((n, char) => n + char.charCodeAt(0), 0) % 3
    : 0;
  const ink = color(colors.accent, ['#ff7953', '#a9d9f0', '#ead781'][variation]!);
  const style = {
    '--cb-spec-accent': ink,
    '--cb-spec-bg': color(colors.background, kind === 'style' ? '#f8f7e9' : '#293d32'),
    '--cb-spec-text': color(colors.foreground, kind === 'brand' ? ink : '#20352d'),
    '--cb-spec-surface': color(colors.surface, '#879f87'),
    '--cb-spec-font': localFamily
      ? '"' + localFamily + '"'
      : typeof font === 'string' && font.trim()
        ? font
        : 'var(--cb-serif)',
  } as CSSProperties;
  const logoId = draft?.logoId ?? (entry?.kind === 'brand' ? entry.logos?.[0]?.assetId : undefined);
  return (
    <div
      aria-hidden="true"
      className={'cb-spec cb-spec-' + kind + ' cb-spec-' + variation}
      style={style}
    >
      {bound.length > 0 && (
        <style>
          {bound
            .map(
              (binding) =>
                '@font-face{font-family:"' +
                localFamily +
                '";src:url("/api/studio/assets/' +
                encodeURIComponent(binding.assetId) +
                '");font-weight:' +
                binding.weight.min +
                ' ' +
                binding.weight.max +
                ';font-display:swap}'
            )
            .join('\n')}
        </style>
      )}
      {kind === 'component' && (
        <>
          <i className="cb-spec-guide" />
          <b>{draft?.name.trim() || entry?.name || 'Subtítulo'}</b>
        </>
      )}
      {kind === 'style' && (
        <>
          <b>Aa</b>
          <span className="cb-spec-bands">
            <i />
            <i />
            <i />
          </span>
        </>
      )}
      {kind === 'brand' && (
        <>
          {logoId ? (
            <Image
              unoptimized
              src={'/api/studio/assets/' + encodeURIComponent(logoId)}
              width={110}
              height={110}
              alt=""
            />
          ) : (
            <b>
              {(draft?.name.trim() || entry?.name || 'Video Wizard')
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((word) => word[0])
                .join('')
                .toLocaleUpperCase('es')}
            </b>
          )}
          <span>{name}</span>
        </>
      )}
    </div>
  );
}
