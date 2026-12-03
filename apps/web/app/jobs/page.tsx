import Link from 'next/link';
import { VideoHeader } from '@/features/video/components/video-header';
import { workspacePage } from '@/server/auth/page-policy';
import { jobHistoryService } from '@/server/services/job-history-service';
import type { JobStatus, JobType } from '@/server/services/job-history-service';
import { JobBadge } from './job-badge';
import { JobFilters } from './job-filters';
import { isActiveJob, jobDate, jobStates, jobTitle, jobTypes } from './job-presentation';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Actividad · Video Wizard' };

export default workspacePage('/jobs', async (user, { searchParams }) => {
  const params = await searchParams;
  const type =
    typeof params.type === 'string' && Object.hasOwn(jobTypes, params.type)
      ? (params.type as JobType)
      : undefined;
  const status =
    typeof params.status === 'string' && Object.hasOwn(jobStates, params.status)
      ? (params.status as JobStatus)
      : undefined;
  const items = await jobHistoryService.listByUser(user.id, { type, status, limit: 100 });
  return (
    <div className="cb-production">
      <VideoHeader
        title="Actividad"
        description="Trabajos, transcripciones y exportaciones del estudio."
      />
      <JobFilters
        active={items.some((job) => isActiveJob(job.status))}
        types={jobTypes}
        states={jobStates}
        type={type}
        status={status}
      />
      <div className="production-job-cols production-job-header" aria-hidden="true">
        <span>Trabajo</span>
        <span>Tipo</span>
        <span>Estado</span>
        <span>Fecha</span>
      </div>
      {items.map((job) => (
        <Link key={job.id} href={'/jobs/' + job.id} className="production-job-cols">
          <strong>{jobTitle(job)}</strong>
          <span>{jobTypes[job.type]}</span>
          <span>
            <JobBadge status={job.status} />
          </span>
          <time dateTime={job.createdAt.toISOString()}>{jobDate(job.createdAt)}</time>
        </Link>
      ))}
      {!items.length && (
        <div className="production-empty">
          <h3>{type || status ? 'No hay trabajos con esos filtros.' : 'Aún no hay trabajos.'}</h3>
          {type || status ? (
            <Link href="/jobs" className="production-link">
              Ver toda la actividad
            </Link>
          ) : (
            <p>
              Las transcripciones, los recortes y las exportaciones que inicies aparecerán aquí.
            </p>
          )}
        </div>
      )}
    </div>
  );
});
