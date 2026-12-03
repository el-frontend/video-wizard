import type {
  EntryOf,
  LibraryEntry,
  LibraryKind,
  TemplatePreviewDraft,
  TemplateOptions,
} from '@workspace/video-project';

export const catalogs = {
  template: {
    href: '/templates',
    name: 'Plantillas',
    create: 'Nueva plantilla',
    description: 'Composiciones reutilizables con formato, tipografía y tratamiento de título.',
  },
  component: {
    href: '/components',
    name: 'Componentes',
    create: 'Nuevo componente',
    description: 'Elementos que puedes insertar como capas en una escena.',
  },
  style: {
    href: '/styles',
    name: 'Estilos',
    create: 'Nuevo estilo',
    description: 'Combinaciones de tinta, tipografía y tratamiento para un montaje.',
  },
  brand: {
    href: '/brands',
    name: 'Marcas',
    create: 'Nueva marca',
    description: 'Identidades que puedes aplicar a los rótulos de un proyecto.',
  },
} satisfies Record<
  LibraryKind,
  { href: string; name: string; create: string; description: string }
>;
export const catalogKinds = ['template', 'component', 'style', 'brand'] as const;
export const mediaNames: Record<string, string> = {
  image: 'Imagen',
  video: 'Vídeo',
  audio: 'Audio',
  font: 'Fuente',
};

export function latestEditions(entries: LibraryEntry[]) {
  const latest = new Map<string, LibraryEntry>();
  for (const entry of entries) {
    if ((latest.get(entry.id)?.version ?? 0) < entry.version) latest.set(entry.id, entry);
  }
  return [...latest.values()];
}

export interface SpecimenDraft {
  name: string;
  colors?: Record<string, string>;
  font?: string;
  fonts?: EntryOf<'style'>['fonts'];
  logoId?: string;
  templateDraft?: TemplatePreviewDraft;
  templateOptions?: TemplateOptions;
}
export type PreviewDraft = (draft: SpecimenDraft) => void;

export function editionHref(kind: LibraryKind, id: string, version?: number) {
  const query = new URLSearchParams();
  if (id === 'new') query.set('stored', '1');
  if (version !== undefined) query.set('version', String(version));
  return catalogs[kind].href + '/' + encodeURIComponent(id) + (query.size ? '?' + query : '');
}
