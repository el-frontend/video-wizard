import Link from 'next/link';
import { Disc3 } from 'lucide-react';

export type ProjectView =
  | 'chat'
  | 'session'
  | 'voice'
  | 'proposal'
  | 'designer'
  | 'script'
  | 'history'
  | 'compare'
  | 'export'
  | 'settings'
  | 'preview';

export function projectViewUrl(project: string, view: ProjectView = 'chat') {
  const id = encodeURIComponent(project);
  if (view === 'chat') return '/create?project=' + id;
  if (view === 'session' || view === 'proposal' || view === 'voice')
    return '/create?project=' + id + '&view=' + view;
  return '/designer/' + id + (view === 'designer' ? '' : '?view=' + view);
}

export function ProjectNavigation({
  project,
  title,
  active,
}: {
  project: string;
  title: string;
  active: ProjectView;
}) {
  const links = [
    ['chat', 'Conversación'],
    ['script', 'Guion'],
    ['designer', 'Diseñador'],
    ['history', 'Historial'],
    ['export', 'Exportar'],
  ] as const;
  const section =
    active === 'session' || active === 'proposal' || active === 'voice'
      ? 'chat'
      : active === 'compare'
        ? 'history'
        : active === 'settings' || active === 'preview'
          ? 'designer'
          : active;
  return (
    <div className="cb-project-bar">
      <nav className="cb-project-nav" aria-label="Navegación del proyecto">
        <Link className="cb-project-name" href="/projects" title={title}>
          <Disc3 size={13} aria-hidden="true" />
          <span>{title}</span>
        </Link>
        {links.map(([view, label]) => (
          <Link
            key={view}
            href={projectViewUrl(project, view)}
            aria-current={section === view ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
