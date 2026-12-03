'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Link2, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { ProjectPage, ProjectSummary } from '@workspace/video-project';
import { CabinaSleeve } from '@/components/cabina/cabina-sleeve';
import { studioNavigation } from '@/features/studio-designer/hooks/project-navigation';
import { CollectionHeading } from '@/features/studio-libraries/components/collection-heading';
import { useProjects } from '../hooks/use-projects';
import { engineName, canvasLabel, timeLabel } from '../project-labels';

export function ProjectRow({ item }: { item: ProjectSummary }) {
  const editor = '/designer/' + encodeURIComponent(item.id);
  const href = item.readOnly ? editor : '/create?project=' + encodeURIComponent(item.id);
  return (
    <li className="cb-project-card">
      <Link
        href={href}
        aria-label={'Abrir ' + item.title}
        onNavigate={(event) => {
          if (item.readOnly && !studioNavigation()) {
            event.preventDefault();
            location.assign(editor);
          }
        }}
      >
        <CabinaSleeve
          title={item.title}
          identity={item.id}
          coverAssetId={item.coverAssetId}
          caption={engineName[item.engine] + ' / Composición'}
          credit={canvasLabel(item.canvas) + ' / ' + timeLabel(item.durationMs)}
          compact
        />
        <span className="cb-card-title">
          <strong>{item.title}</strong>
          <ArrowUpRight size={17} aria-hidden="true" />
        </span>
      </Link>
      <div className="cb-card-meta">
        <span>
          {engineName[item.engine]} · {canvasLabel(item.canvas)}
        </span>
        <span>
          {item.readOnly
            ? 'Solo lectura'
            : item.sceneCount === undefined
              ? timeLabel(item.durationMs)
              : item.sceneCount + (item.sceneCount === 1 ? ' escena' : ' escenas')}
        </span>
      </div>
    </li>
  );
}

export function ProjectLibrary({ initial, ownerId }: { initial: ProjectPage; ownerId: string }) {
  const { page, loadingPage, error, more, refresh } = useProjects(initial, ownerId);
  const [search, setSearch] = useState('');
  const router = useRouter();
  useEffect(() => {
    if (window.location.hash === '#new-project') router.replace('/projects/new');
  }, [router]);
  const query = search.trim().toLocaleLowerCase('es');
  const items = page.items.filter(({ title }) => title.toLocaleLowerCase('es').includes(query));
  return (
    <section lang="es" className="studio-workspace cb-collection">
      <CollectionHeading
        title="Proyectos"
        description="Elige un proyecto para retomar su conversación o su montaje."
      >
        <Link className="studio-secondary" href="/projects/import">
          <Link2 size={16} /> Importar
        </Link>
        <Link className="studio-primary" href="/projects/new">
          <Plus size={16} /> Nuevo proyecto
        </Link>
      </CollectionHeading>
      <div className="cb-collection-filters">
        <label className="cb-search">
          Buscar proyecto
          <input
            value={search}
            type="search"
            placeholder="Nombre del proyecto"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <span className="cb-fine">
          {page.items.length}
          {page.nextCursor ? '+' : ''} en la estantería
        </span>
      </div>
      {items.length ? (
        <ul className="cb-project-grid">
          {items.map((item) => (
            <ProjectRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <div className="cb-collection-empty">
          <h2>{query ? 'Sin coincidencias' : 'Tu estantería está vacía'}</h2>
          {query ? (
            <button type="button" className="cb-inline-link" onClick={() => setSearch('')}>
              Borrar búsqueda
            </button>
          ) : (
            <p>
              Crea un proyecto en blanco o{' '}
              <Link className="cb-inline-link" href="/create">
                empieza con una idea en el chat creativo
              </Link>
              .
            </p>
          )}
        </div>
      )}
      {page.nextCursor && (
        <button
          className="studio-secondary cb-more"
          type="button"
          disabled={loadingPage}
          onClick={more}
        >
          {loadingPage ? 'Cargando proyectos…' : 'Cargar más proyectos'}
        </button>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          <button type="button" className="cb-inline-link" disabled={loadingPage} onClick={refresh}>
            Reintentar
          </button>
        </p>
      )}
    </section>
  );
}
