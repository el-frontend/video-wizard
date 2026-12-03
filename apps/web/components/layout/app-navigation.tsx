'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Grid2X2, Library, PanelsTopLeft, Settings, Terminal } from 'lucide-react';
import { CabinaBrand } from '@/components/cabina/cabina-brand';

const primary = [
  ['Inicio', '/'],
  ['Proyectos', '/projects'],
  ['Biblioteca', '/library'],
  ['Herramientas', '/herramientas'],
  ['Actividad', '/jobs'],
] as const;
const collections = [
  ['Biblioteca', '/library'],
  ['Recursos', '/assets'],
  ['Plantillas', '/templates'],
  ['Componentes', '/components'],
  ['Estilos', '/styles'],
  ['Marcas', '/brands'],
] as const;
const tools = [
  ['Shorts', '/shorts'],
  ['Subtítulos', '/subtitle-generator'],
  ['Cabina de voz', '/herramientas/voz'],
  ['Análisis de vídeo', '/video-wizard'],
  ['Análisis de texto', '/content-intelligence'],
  ['Remotion', '/remotion/studio'],
] as const;

export function AppNavigation({ projectId }: { projectId?: string }) {
  const pathname = usePathname();
  const matches = (href: string) =>
    href === pathname || (href !== '/' && pathname.startsWith(href + '/'));
  const library = collections.some(([, href]) => matches(href));
  const production =
    matches('/herramientas') || tools.some(([, href]) => matches(href)) || matches('/editor');
  const selected = library
    ? '/library'
    : production
      ? '/herramientas'
      : matches('/create') || matches('/designer')
        ? '/projects'
        : undefined;
  const context = library ? collections : production ? tools : [];
  const ContextIcon = library ? Library : PanelsTopLeft;
  return (
    <header className="cb-top">
      <a className="cb-skip" href="#workspace">
        Saltar al contenido
      </a>
      <div className="cb-bar">
        <CabinaBrand />
        <nav aria-label="Navegación principal" className="cb-nav">
          {primary.map(([text, href]) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
              data-section={selected === href || matches(href) || undefined}
            >
              {text}
            </Link>
          ))}
        </nav>
        <div className="cb-top-actions">
          <Link
            href="/vistas"
            className="cb-map-link"
            aria-current={matches('/vistas') ? 'page' : undefined}
          >
            <Grid2X2 size={16} aria-hidden="true" /> Vistas
          </Link>
          <Link
            className="cb-session-link"
            href={projectId ? '/sesion?project=' + encodeURIComponent(projectId) : '/sesion'}
            aria-current={matches('/sesion') ? 'page' : undefined}
          >
            <Terminal size={16} aria-hidden="true" /> Agente
          </Link>
          <Link
            href="/settings"
            className="cb-settings-link"
            aria-label="Ajustes de cuenta"
            title="Ajustes de cuenta"
            aria-current={matches('/settings') ? 'page' : undefined}
          >
            <Settings size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
      {context.length > 0 && (
        <div className="cb-context">
          <nav aria-label={library ? 'Colecciones' : 'Producción'} className="cb-context-inner">
            <strong>
              <ContextIcon size={15} aria-hidden="true" />
              {library ? 'Colecciones' : 'Producción'}
            </strong>
            {context.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? 'page' : undefined}
                data-section={matches(href) || undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
