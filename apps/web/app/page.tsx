import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Disc, MessageSquare, Terminal } from 'lucide-react';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import { ProjectService } from '@/server/services/studio/project-service';
import { RequestService } from '@/server/services/studio/request-service';
import { WorkspaceDrafts } from '@/features/studio-projects/components/workspace-drafts';
import { ProjectRow } from '@/features/studio-projects/components/project-library';
import { engineName } from '@/features/studio-projects/project-labels';
import { FirstIdeaComposer } from '@/features/studio-creative/components/first-idea-composer';
import { CabinaDeck } from '@/components/cabina/cabina-deck';
import { ProductionTools } from '@/components/cabina/production-tools';

export default workspacePage('/', async (user) => {
  const { items } = await new ProjectService(db).list(user.id);
  const project = items.find((item) => !item.readOnly);
  const bindings = project ? await new RequestService(db).projectAgents(user.id, [project.id]) : [];
  const names = [
    ...new Set(bindings.map((binding) => (binding.provider === 'codex' ? 'Codex' : 'Claude Code'))),
  ];
  return (
    <div className="cb-wrap cb-home">
      <div className="cb-home-grid">
        <section className="cb-project-on-deck" aria-labelledby="project-on-deck">
          <p className="cb-kicker">
            <Disc size={15} aria-hidden="true" />
            {project ? 'Proyecto en la mesa' : 'En el reproductor'}
          </p>
          <h2 id="project-on-deck" className="cb-hero-heading">
            {project?.title ?? 'Ruido lunar'}
          </h2>
          <CabinaDeck
            title={project?.title ?? 'Ruido lunar'}
            projectId={project?.id}
            coverAssetId={project?.coverAssetId}
            revision={project?.revision}
            engine={project && engineName[project.engine]}
            durationMs={project?.durationMs}
          />
        </section>
        <section className="cb-home-chat">
          <p className="cb-kicker">
            <MessageSquare size={15} aria-hidden="true" /> Chat creativo
          </p>
          <h1 className="cb-hero-heading">¿Qué quieres crear?</h1>
          <p className="cb-intro">
            Empieza por una idea o vuelve a la conversación de tu proyecto.
          </p>
          <FirstIdeaComposer ownerId={user.id} />
          {project ? (
            <div className="cb-resume">
              <span className="cb-agent-icon">
                <Terminal size={16} aria-hidden="true" />
              </span>
              <div>
                <b>{project.title}</b>
                <small>{names.length ? names.join(' / ') : 'Agente por vincular'}</small>
              </div>
              <Link className="cb-quiet" href={'/create?project=' + project.id}>
                <ArrowRight size={16} />
                Continuar
              </Link>
            </div>
          ) : (
            <Link className="cb-quiet cb-home-fresh" href="/projects/new">
              Empezar con un proyecto en blanco <ArrowUpRight size={16} />
            </Link>
          )}
        </section>
      </div>
      <section className="cb-section" aria-labelledby="shelf-title">
        <div className="cb-section-head">
          <h2 id="shelf-title">Proyectos en la estantería</h2>
          <Link href="/projects" className="cb-quiet">
            <ArrowUpRight size={16} /> Ver proyectos
          </Link>
        </div>
        {items.length ? (
          <ul className="cb-rack">
            {items.slice(0, 3).map((item) => (
              <ProjectRow key={item.id} item={item} />
            ))}
          </ul>
        ) : (
          <div className="cb-empty-shelf">
            <strong>Tu estantería está vacía</strong>
            <span>Tu primer proyecto aparecerá aquí al enviar una idea.</span>
          </div>
        )}
      </section>
      <WorkspaceDrafts ownerId={user.id} />
      <section className="cb-section" aria-labelledby="production-tools">
        <div className="cb-section-head">
          <h2 id="production-tools">Herramientas de producción</h2>
          <Link href="/herramientas" className="cb-quiet">
            <ArrowUpRight size={16} /> Abrir herramientas
          </Link>
        </div>
        <ProductionTools />
      </section>
    </div>
  );
});
