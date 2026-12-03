import Link from 'next/link';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import { ProjectService } from '@/server/services/studio/project-service';
import { AssetService } from '@/server/services/studio/asset-service';
import { jobHistoryService } from '@/server/services/job-history-service';
import { ViewDirectory, type DirectoryGroup } from '@/components/cabina/view-directory';

export const metadata = { title: 'Mapa de vistas · Cabina' };

export default workspacePage('/vistas', async (user) => {
  const [projects, jobs, assets] = await Promise.all([
    new ProjectService(db).list(user.id),
    jobHistoryService.listByUser(user.id, { limit: 1 }),
    new AssetService(db).list(user.id),
  ]);
  const project = projects.items.find((item) => !item.readOnly);
  const original = projects.items.find((item) => item.readOnly);
  const chat = project ? '/create?project=' + project.id : '/create';
  const design = project ? '/designer/' + project.id : '/projects/new';
  const link = (label: string, href: string, note?: string) => ({ label, href, note });
  const editorView = (label: string, view?: string) =>
    link(
      label,
      project && view ? design + '?view=' + view : design,
      !project ? 'Crear un proyecto' : undefined
    );
  const groups: DirectoryGroup[] = [
    {
      title: 'Estudio',
      links: [
        link('Inicio', '/'),
        link('Chat creativo', chat),
        link('Nuevo chat', '/create'),
        link('Proyectos', '/projects'),
        link('Nuevo proyecto', '/projects/new'),
        link('Importar proyecto', '/projects/import'),
        link('Sesión del agente', project ? chat + '&view=session' : '/sesion'),
        link('Nota de voz', project ? chat + '&view=voice' : '/create?view=voice'),
        link('Actividad', '/jobs'),
        link(
          'Detalle del trabajo',
          jobs[0] ? '/jobs/' + jobs[0].id : '/jobs',
          jobs[0] ? undefined : 'Ver trabajos de la cuenta'
        ),
      ],
    },
    {
      title: 'Mesa de edición',
      links: [
        editorView('Diseñador'),
        editorView('Guion', 'script'),
        editorView('Previsualización', 'preview'),
        link(
          'Revisar propuesta',
          project ? chat + '&view=proposal' : chat,
          !project ? 'Abrir un chat' : undefined
        ),
        editorView('Historial', 'history'),
        editorView('Comparar revisiones', 'compare'),
        editorView('Configuración de proyecto', 'settings'),
        editorView('Exportar', 'export'),
        link(
          'Archivo original',
          original ? '/designer/' + original.id : '/projects/import',
          original ? undefined : 'Importar material'
        ),
        link('Editor de clips', '/jobs?type=clip_creation', 'Elegir un trabajo con clips'),
      ],
    },
    {
      title: 'Biblioteca',
      links: [
        link('Biblioteca', '/library'),
        link('Recursos', '/assets'),
        link(
          'Detalle del recurso',
          assets.items[0] ? '/assets/' + assets.items[0].id : '/assets',
          assets.items[0] ? undefined : 'Abrir recursos'
        ),
        link('Plantillas', '/templates'),
        link('Editor de plantilla', '/templates/new'),
        link('Componentes', '/components'),
        link('Editor de componente', '/components/new'),
        link('Estilos', '/styles'),
        link('Editor de estilo', '/styles/new'),
        link('Marcas', '/brands'),
        link('Editor de marca', '/brands/new'),
      ],
    },
    {
      title: 'Herramientas',
      links: [
        link('Herramientas de producción', '/herramientas'),
        link('Cabina de voz', '/herramientas/voz'),
        link('Importar material', '/subtitle-generator#material'),
        link(
          'Preparación del material',
          '/video-wizard#material',
          'Elegir un vídeo para procesarlo'
        ),
        link('Shorts', '/shorts'),
        link('Subtítulos', '/subtitle-generator'),
        link('Silencios y muletillas', '/subtitle-generator#limpieza'),
        link('Análisis de vídeo', '/video-wizard'),
        link('Análisis de texto', '/content-intelligence'),
      ],
    },
    {
      title: 'Cuenta y acceso',
      links: [
        link('Documentación', '/docs'),
        link('Ajustes de cuenta y ElevenLabs', '/settings'),
        link('Iniciar sesión', '/signin'),
        link('Crear cuenta', '/signup'),
        link('Autorizar CLI', '/cli/authorize'),
        link('Acceso a Remotion', '/remotion/studio'),
      ],
    },
  ];
  return (
    <section className="cb-wrap">
      <h1 className="cb-heading">Mapa de vistas</h1>
      <p className="cb-intro">
        {project ? (
          <>
            Los accesos de edición abren{' '}
            <Link className="underline" href={design}>
              {project.title}
            </Link>
            . Puedes elegir otro montaje en Proyectos.
          </>
        ) : (
          'Encuentra una herramienta o elige dónde empezar tu próximo proyecto.'
        )}
      </p>
      <ViewDirectory groups={groups} />
    </section>
  );
});
