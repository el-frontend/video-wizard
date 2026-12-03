import Link from 'next/link';
import { ArrowLeft, Download, Scissors } from 'lucide-react';
import type { AssetDescriptor } from '@workspace/video-project';
import { timeLabel } from '@/features/studio-projects/project-labels';
import { mediaNames } from '../catalog';
import { CollectionHeading } from './collection-heading';
import { UseInProject } from './use-in-project';
import { AssetPreview } from './asset-preview';

export function AssetDetail({ asset }: { asset: AssetDescriptor }) {
  const kind = asset.mediaType.split('/')[0]!;
  const src = '/api/studio/assets/' + encodeURIComponent(asset.id);
  return (
    <section className="studio-workspace cb-collection" lang="es">
      <CollectionHeading title={asset.name} description="Archivo guardado en tu biblioteca.">
        <Link href="/assets" className="studio-secondary">
          <ArrowLeft size={16} /> Volver a recursos
        </Link>
      </CollectionHeading>
      <div className="cb-collection-split">
        <section className={'cb-asset-display cb-display-' + kind} aria-label="Vista previa">
          {['audio', 'image', 'video'].includes(kind) ? (
            <AssetPreview key={asset.id} asset={asset} />
          ) : (
            <div className="cb-file-spec" aria-label="Archivo descargable">
              {kind === 'font' ? 'Aa' : asset.name.split('.').pop()?.toUpperCase()}
            </div>
          )}
        </section>
        <aside className="cb-pane cb-collection-stack">
          <h2>Ficha del recurso</h2>
          <dl className="cb-properties">
            <div>
              <dt>Tipo</dt>
              <dd>{mediaNames[kind] ?? 'Archivo'}</dd>
            </div>
            <div>
              <dt>Formato</dt>
              <dd>{asset.mediaType}</dd>
            </div>
            {asset.width && asset.height && (
              <div>
                <dt>Dimensiones</dt>
                <dd>
                  {asset.width} × {asset.height}
                </dd>
              </div>
            )}
            {asset.durationMs !== undefined && (
              <div>
                <dt>Duración</dt>
                <dd>{timeLabel(asset.durationMs)}</dd>
              </div>
            )}
          </dl>
          <div className="cb-collection-actions">
            {kind === 'video' && (
              <Link
                className="studio-primary"
                href={'/shorts?source=' + encodeURIComponent(asset.id)}
              >
                <Scissors size={16} /> Crear shorts
              </Link>
            )}
            <a className="studio-secondary" href={src} download={asset.name}>
              <Download size={16} /> Descargar
            </a>
          </div>
          {['image', 'audio', 'video'].includes(kind) && (
            <UseInProject key={asset.id} material={asset} ownerId={asset.ownerId} />
          )}
        </aside>
      </div>
    </section>
  );
}
