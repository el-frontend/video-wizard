import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Film } from 'lucide-react';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import { AssetService } from '@/server/services/studio/asset-service';
import { LibraryService } from '@/server/services/studio/library-service';
import { CollectionHeading } from '@/features/studio-libraries/components/collection-heading';
import { CatalogSpecimen } from '@/features/studio-libraries/components/catalog-specimen';
import { catalogs, catalogKinds, latestEditions } from '@/features/studio-libraries/catalog';

export const metadata = { title: 'Biblioteca · Video Wizard' };
const mediaShelves = [
  { label: 'Imágenes', type: 'image', photo: 'astronaut' },
  { label: 'Vídeos', type: 'video', photo: 'print' },
  { label: 'Audio', type: 'audio', photo: 'earth' },
  { label: 'Fuentes', type: 'font', photo: 'control' },
] as const;

export default workspacePage('/library', async (user) => {
  const catalog = new LibraryService(db);
  const [images, ...lists] = await Promise.all([
    new AssetService(db).list(user.id, undefined, 'image'),
    ...catalogKinds.map(async (kind) => ({
      kind,
      entries: latestEditions(await catalog.list(user.id, { kind })),
    })),
  ]);
  const imageLinks = images.items.slice(0, 4).map((a) => ({
    href: '/assets/' + encodeURIComponent(a.id),
    src: '/api/studio/assets/' + encodeURIComponent(a.id),
    label: a.name,
  }));
  const shelf = [
    ...imageLinks,
    ...mediaShelves.slice(imageLinks.length).map((s) => ({
      href: '/assets?media=' + s.type,
      src: '/cabina/' + s.photo + '.webp',
      label: s.label,
    })),
  ];
  return (
    <section className="studio-workspace cb-collection" lang="es">
      <CollectionHeading title="Biblioteca" description="Material compartido entre tus proyectos.">
        <Link href="/assets" className="studio-primary">
          <Film size={16} /> Abrir recursos
        </Link>
      </CollectionHeading>
      <div className="cb-film-shelf">
        {shelf.map((s) => (
          <Link href={s.href} key={s.href}>
            <div>
              <Image
                fill
                unoptimized={s.src.startsWith('/api/')}
                src={s.src}
                alt=""
                sizes="(max-width: 660px) 48vw, 25vw"
              />
            </div>
            <span>{s.label}</span>
          </Link>
        ))}
      </div>
      <section className="cb-collection-section">
        <h2>Colecciones del estudio</h2>
        <div className="cb-collection-grid">
          {lists.map(({ kind, entries }) => (
            <Link href={catalogs[kind].href} className="cb-catalog-card" key={kind}>
              <CatalogSpecimen kind={kind} entry={entries[0]} />
              <span className="cb-card-title">
                <strong>{catalogs[kind].name}</strong>
                <ArrowUpRight size={17} aria-hidden="true" />
              </span>
              <small>{entries.length} en la colección</small>
            </Link>
          ))}
        </div>
      </section>
    </section>
  );
});
