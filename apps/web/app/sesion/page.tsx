import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import { ProjectNotFoundError, ProjectService } from '@/server/services/studio/project-service';
import { ValidationError } from '@/server/lib/utils';
import { RequestService } from '@/server/services/studio/request-service';

export const metadata = { title: 'Sesiones del agente · Cabina' };

export default workspacePage('/sesion', async (user, { searchParams }) => {
  const { cursor, project } = await searchParams;
  const service = new ProjectService(db);
  let readOnly = false;
  if (typeof project === 'string') {
    const record = await service.get(user.id, project).catch((error: unknown) => {
      if (error instanceof ProjectNotFoundError) notFound();
      throw error;
    });
    readOnly = record.importContext?.mode === 'original';
    if (!readOnly) redirect('/create?project=' + encodeURIComponent(project) + '&view=session');
  }
  const page = await service
    .list(user.id, typeof cursor === 'string' ? cursor : undefined)
    .catch((error: unknown) => {
      if (error instanceof ValidationError) notFound();
      throw error;
    });
  const projects = page.items.filter((item) => !item.readOnly);
  const bindings = await new RequestService(db).projectAgents(
    user.id,
    projects.map((item) => item.id)
  );
  return (
    <section className="cb-wrap">
      <h1 className="cb-heading">Sesiones del agente</h1>
      <p className="cb-intro">
        Elige el proyecto que quieres continuar desde una conversación de Codex o Claude Code.
      </p>
      {readOnly && (
        <p className="studio-warning">
          El archivo original es de solo lectura. Selecciona un proyecto editable para vincular una
          sesión.
        </p>
      )}
      {projects.length ? (
        <ul className="cb-directory-list">
          {projects.map((item) => {
            const providers = bindings
              .filter((row) => row.projectId === item.id)
              .map((row) => (row.provider === 'codex' ? 'Codex' : 'Claude Code'));
            return (
              <li key={item.id}>
                <Link
                  href={'/create?project=' + item.id + '&view=session'}
                  className="cb-directory-row"
                >
                  <span>
                    <b>{item.title}</b>
                    <small>
                      {providers.length
                        ? 'Vinculado a ' + providers.join(' y ')
                        : 'Vincular una conversación'}
                    </small>
                  </span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="cb-empty-shelf">
          {cursor
            ? 'Esta página contiene archivos de solo lectura.'
            : 'Crea un proyecto desde el chat para vincular tu primera sesión.'}
        </p>
      )}
      <div className="cb-directory-actions">
        <Link href="/create" className="cb-primary">
          <MessageSquare size={16} /> Nuevo chat
        </Link>
        {page.nextCursor && (
          <Link className="cb-secondary" href={'/sesion?cursor=' + page.nextCursor}>
            Más proyectos
          </Link>
        )}
        {cursor && (
          <Link className="cb-quiet" href="/sesion">
            Volver al principio
          </Link>
        )}
      </div>
    </section>
  );
});
