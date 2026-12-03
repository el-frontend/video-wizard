import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Activity, ArrowUpRight, Download } from 'lucide-react';
import { VideoHeader } from '@/features/video/components/video-header';
import { AnalysisResults } from '@/features/video/components/analysis-results';
import { workspacePage } from '@/server/auth/page-policy';
import { jobHistoryService } from '@/server/services/job-history-service';
import { publicJob } from '@/server/services/owned-media-service';
import { exportsService } from '@/server/services/studio/export-service';
import { ContentAnalysisSchema } from '@/server/types/content-analysis';
import { JobBadge } from '../job-badge';
import { isActiveJob, jobDate, jobTitle, jobTypes } from '../job-presentation';
import { JobActions } from './job-actions';

export const metadata = { title: 'Detalle del trabajo · Video Wizard' };

export default workspacePage('/jobs/[id]', async (user, { params }) => {
  const { id } = await params;
  const row = await jobHistoryService.getById(id!, user.id);
  if (!row) notFound();
  const job = publicJob(row);
  const studio =
    job.type === 'studio_export' ? await exportsService.get(user.id, job.id) : undefined;
  const active = isActiveJob(job.status);
  const result = job.resultData;
  const output =
    result && typeof result === 'object'
      ? 'videoUrl' in result
        ? result.videoUrl
        : 'output_url' in result
          ? result.output_url
          : undefined
      : undefined;
  const media =
    typeof output === 'string' && output.startsWith('/api/studio/assets/') ? output : undefined;
  const canEdit =
    !!result &&
    job.status === 'completed' &&
    ['transcription', 'render', 'clip_creation'].includes(job.type);
  const analysis =
    job.type === 'analysis' && job.status === 'completed'
      ? ContentAnalysisSchema.safeParse(result).data
      : undefined;
  const input =
    job.inputData && typeof job.inputData === 'object'
      ? (job.inputData as Record<string, unknown>)
      : {};
  const metadata: [string, string][] = [];
  if (typeof input.template === 'string') metadata.push(['Plantilla', input.template]);
  if (typeof input.aspectRatio === 'string') metadata.push(['Formato', input.aspectRatio]);
  if (typeof input.language === 'string')
    metadata.push(['Idioma', input.language === 'auto' ? 'Automático' : input.language]);
  if (typeof input.transcriptLength === 'number')
    metadata.push([
      'Texto de origen',
      input.transcriptLength.toLocaleString('es-ES') + ' caracteres',
    ]);
  if (Array.isArray(input.subtitles)) metadata.push(['Subtítulos', String(input.subtitles.length)]);
  if (
    result &&
    typeof result === 'object' &&
    'totalSegments' in result &&
    typeof result.totalSegments === 'number'
  )
    metadata.push(['Segmentos transcritos', String(result.totalSegments)]);
  const progress = job.status === 'completed' ? 100 : job.progress;
  return (
    <div className="cb-production">
      <VideoHeader
        title={jobTitle(row)}
        description={jobTypes[job.type] + ' · ' + jobDate(job.createdAt)}
      >
        <Link href="/jobs" className="production-secondary">
          <Activity aria-hidden="true" />
          Volver a actividad
        </Link>
      </VideoHeader>
      <div className="production-split">
        <section className="production-pane production-stack">
          <div className="production-between">
            <h2>Estado del trabajo</h2>
            <JobBadge status={job.status} />
          </div>
          <progress
            className="production-meter"
            aria-label="Progreso del trabajo"
            max={100}
            value={progress}
          />
          <p className="production-time">{progress}%</p>
          {job.errorMessage && (
            <p role="alert" className="production-alert">
              {job.errorMessage}
            </p>
          )}
          <dl className="production-meta">
            {studio && (
              <>
                <div>
                  <dt>Revisión</dt>
                  <dd>{studio.revision.slice(0, 8)}</dd>
                </div>
                <div>
                  <dt>Motor</dt>
                  <dd>{studio.engine === 'remotion' ? 'Remotion' : 'HyperFrames'}</dd>
                </div>
              </>
            )}
            {metadata.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            <div>
              <dt>Identificador</dt>
              <dd>{job.id}</dd>
            </div>
            {job.startedAt && (
              <div>
                <dt>Inicio</dt>
                <dd>{jobDate(job.startedAt)}</dd>
              </div>
            )}
            {job.completedAt && (
              <div>
                <dt>Fin</dt>
                <dd>{jobDate(job.completedAt)}</dd>
              </div>
            )}
            {job.startedAt && job.completedAt && (
              <div>
                <dt>Duración</dt>
                <dd>
                  {((job.completedAt.getTime() - job.startedAt.getTime()) / 1000).toLocaleString(
                    'es-ES',
                    { maximumFractionDigits: 2 }
                  )}{' '}
                  s
                </dd>
              </div>
            )}
          </dl>
          <JobActions
            key={job.id}
            id={job.id}
            active={active}
            projectId={studio?.projectId}
            revision={studio?.revision}
            canCancel={!!studio && ['queued', 'running'].includes(studio.status)}
            canRetry={!!studio && ['failed', 'cancelled'].includes(studio.status)}
          />
        </section>
        <section className="production-stack">
          <h2>Entrega</h2>
          {media && (
            <>
              <div className="production-monitor">
                <video
                  src={media}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label="Vídeo exportado"
                />
              </div>
              <a className="production-secondary" href={media} download>
                <Download aria-hidden="true" />
                Descargar vídeo
              </a>
            </>
          )}
          {studio?.artifacts.map((file) => (
            <a key={file.name} className="production-secondary" href={file.url} download>
              <Download aria-hidden="true" />
              {file.name === 'video.mp4' ? 'Descargar vídeo MP4' : file.name}
            </a>
          ))}
          {canEdit && (
            <Link className="production-secondary" href={'/editor/' + job.id}>
              Abrir {job.type === 'transcription' ? 'la transcripción' : 'el clip'} en el editor
              <ArrowUpRight aria-hidden="true" />
            </Link>
          )}
          {analysis && <AnalysisResults analysis={analysis} />}
          {!media && !studio?.artifacts.length && !canEdit && !analysis && (
            <p className="production-note">
              {active
                ? 'La entrega aparecerá aquí cuando termine el trabajo.'
                : 'Este trabajo no tiene archivos de entrega.'}
            </p>
          )}
          {studio && (
            <Link href={'/designer/' + studio.projectId} className="production-link">
              Abrir proyecto
              <ArrowUpRight aria-hidden="true" />
            </Link>
          )}
        </section>
      </div>
    </div>
  );
});
