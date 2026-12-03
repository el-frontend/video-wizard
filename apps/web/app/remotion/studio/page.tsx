import Link from 'next/link';
import { Clapperboard } from 'lucide-react';
import { VideoHeader } from '@/features/video/components/video-header';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import { ProjectService } from '@/server/services/studio/project-service';

export const metadata = { title: 'Acceso a Remotion · Video Wizard' };

export default workspacePage('/remotion/studio', async (user) => {
  const page = await new ProjectService(db).list(user.id);
  const project = page.items.find((item) => item.engine === 'remotion');
  return (
    <div className="cb-production production-narrow">
      <VideoHeader title="Acceso a Remotion" />
      <section className="production-pane production-stack">
        <h2>Motor de composición</h2>
        <p>
          El acceso independiente a Remotion está sin configurar. Usa el Diseñador para
          previsualizar una composición y exportar su revisión guardada.
        </p>
        <div className="production-actions">
          {project && (
            <Link className="production-action" href={'/designer/' + project.id}>
              <Clapperboard aria-hidden="true" />
              Abrir {project.title}
            </Link>
          )}
          <Link className={project ? 'production-secondary' : 'production-action'} href="/projects">
            {project ? 'Ver proyectos' : 'Abrir la biblioteca de proyectos'}
          </Link>
        </div>
      </section>
    </div>
  );
});
