'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { ImportContext } from '@workspace/video-project';
import { CollectionHeading } from '@/features/studio-libraries/components/collection-heading';
import { ImportSource } from './import-source';

export function ProjectImport({
  ownerId,
  motion,
  jobs,
  page,
  hasMore,
}: {
  ownerId: string;
  motion: Record<string, string>;
  jobs: Record<string, string>;
  page: number;
  hasMore: boolean;
}) {
  const [kind, setKind] = useState<ImportContext['kind']>(
    Object.keys(motion).length || !Object.keys(jobs).length ? 'motion-studio' : 'legacy-job'
  );
  const labels = kind === 'motion-studio' ? motion : jobs;
  const sources = Object.keys(labels);
  return (
    <section className="studio-workspace cb-collection" lang="es">
      <CollectionHeading
        title="Importar proyecto"
        description="Recupera una fuente de Motion Studio o un trabajo anterior de Video Wizard."
      >
        <Link href="/projects" className="studio-secondary">
          <ArrowLeft size={16} /> Volver a proyectos
        </Link>
      </CollectionHeading>
      <div className="cb-split-equal">
        <div className="cb-pane cb-form">
          <label>
            Origen
            <select
              value={kind}
              onChange={(e) =>
                setKind(e.target.value === 'legacy-job' ? 'legacy-job' : 'motion-studio')
              }
            >
              <option value="motion-studio">Motion Studio</option>
              <option value="legacy-job">Trabajo de Video Wizard</option>
            </select>
          </label>
          {sources.length ? (
            <ImportSource
              key={kind + page}
              owner={ownerId}
              kind={kind}
              sources={sources}
              labels={labels}
              chooser
            />
          ) : (
            <p className="cb-collection-empty">
              {kind === 'motion-studio'
                ? 'No tienes fuentes de Motion Studio registradas.'
                : 'No hay trabajos con vídeo importable en esta página.'}
            </p>
          )}
          {kind === 'legacy-job' && (
            <div className="cb-collection-actions">
              {page > 1 && (
                <Link className="studio-secondary" href={'/projects/import?page=' + (page - 1)}>
                  Trabajos anteriores
                </Link>
              )}
              {hasMore && (
                <Link className="studio-secondary" href={'/projects/import?page=' + (page + 1)}>
                  Ver más trabajos
                </Link>
              )}
              <Link className="cb-inline-link" href="/jobs">
                Ver actividad
              </Link>
            </div>
          )}
        </div>
        <div className="cb-import-art">
          <Image src="/cabina/control.webp" alt="" width={640} height={480} />
          <span>Archivo de producción</span>
        </div>
      </div>
    </section>
  );
}
