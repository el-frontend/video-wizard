import type { Metadata } from 'next';
import Link from 'next/link';
import '@/features/studio-designer/cabina-editor.css';
import { notFound } from 'next/navigation';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import { ProjectNotFoundError, ProjectService } from '@/server/services/studio/project-service';
import { Designer } from '@/features/studio-designer/components/designer';

export const metadata: Metadata = { title: 'Diseñador · Video Wizard' };

export default workspacePage('/designer/[id]', async (user, { params, searchParams }) => {
  const { id } = await params;
  const initial = await new ProjectService(db).get(user.id, id!).catch((error: unknown) => {
    if (error instanceof ProjectNotFoundError) notFound();
    throw error;
  });
  if (initial.importContext?.mode === 'original')
    return (
      <section className="studio-workspace cb-editor-workspace" lang="es">
        <div className="cb-editor-wrap">
          <header className="cb-page-title">
            <h1>Archivo original</h1>
            <p>{initial.document.title} · Solo lectura</p>
          </header>
          <div className="cb-balanced">
            <div className="cb-original-screen">
              {initial.importContext.originalAssetId ? (
                <video
                  controls
                  playsInline
                  preload="metadata"
                  aria-label="Reproducir archivo original"
                  src={
                    '/api/studio/assets/' +
                    encodeURIComponent(initial.importContext.originalAssetId)
                  }
                />
              ) : (
                <p>Falta el vídeo original registrado.</p>
              )}
            </div>
            <section className="cb-paper-panel cb-stack">
              <h2>Fuente registrada</h2>
              <p>
                Este archivo conserva el montaje original. Puedes importar otra fuente para trabajar
                con escenas editables.
              </p>
              <div className="cb-editor-actions">
                <Link className="studio-secondary" href="/projects/import">
                  Importar al estudio
                </Link>
                {initial.importContext.originalAssetId && (
                  <a
                    className="cb-quiet"
                    download
                    href={
                      '/api/studio/assets/' +
                      encodeURIComponent(initial.importContext.originalAssetId)
                    }
                  >
                    Descargar archivo
                  </a>
                )}
              </div>
            </section>
          </div>
        </div>
      </section>
    );
  const { shorts, view, revision } = await searchParams;
  const opened =
    view === 'script' ||
    view === 'history' ||
    view === 'compare' ||
    view === 'export' ||
    view === 'settings' ||
    view === 'preview'
      ? view
      : 'designer';
  const shortsSource =
    typeof shorts === 'string' && initial.document.assetIds.includes(shorts) ? shorts : undefined;
  return (
    <Designer
      key={id}
      initial={initial}
      shortsSource={shortsSource}
      view={opened}
      revision={typeof revision === 'string' ? revision : undefined}
    />
  );
});
