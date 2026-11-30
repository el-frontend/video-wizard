import Link from 'next/link';
import { ExportService } from '@/server/services/studio/export-service';
import { publicJob } from '@/server/services/owned-media-service';
import { History } from 'lucide-react';

import { Badge } from '@workspace/ui/components/badge';
import { Card } from '@workspace/ui/components/card';

import { workspacePage } from '@/server/auth/page-policy';
import {
  type JobStatus,
  type JobType,
  jobHistoryService,
} from '@/server/services/job-history-service';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Actividad · Video Wizard',
};

const TYPE_LABELS: Record<JobType, string> = {
  transcription: 'Transcripción',
  render: 'Video',
  clip_creation: 'Clip',
  analysis: 'Análisis',
  studio_export: 'Exportación de Studio',
};

const STATUS_LABELS: Record<JobStatus, string> = {
  pending: 'Pendiente',
  queued: 'En cola',
  processing: 'En curso',
  completed: 'Completado',
  failed: 'Fallido',
  cancelled: 'Cancelado',
  cancelling: 'Cancelando',
};
const STATUS_VARIANTS: Record<JobStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  pending: 'outline',
  queued: 'outline',
  processing: 'secondary',
  completed: 'default',
  failed: 'destructive',
  cancelled: 'outline',
  cancelling: 'secondary',
};

export default workspacePage('/jobs', async (user, { searchParams }) => {
  const { type, status } = await searchParams;

  const items = await jobHistoryService.listByUser(user.id, {
    type: isJobType(type) ? type : undefined,
    status: isJobStatus(status) ? status : undefined,
    limit: 100,
  });

  const studioJobs = await new ExportService().forActivity(
    user.id,
    items.filter((job) => job.type === 'studio_export').map((job) => job.id)
  );
  const byId = new Map(studioJobs.map((job) => [job.id, job]));
  const rows = items.map((job) => ({ job: publicJob(job), studio: byId.get(job.id) ?? null }));
  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <header className="mb-8 flex items-center gap-3">
        <div className="bg-primary/10 flex h-10 w-10 items-center justify-center rounded-lg">
          <History className="text-primary h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Actividad</h1>
          <p className="text-muted-foreground text-sm">
            Consulta el progreso y descarga tus videos terminados.
          </p>
        </div>
      </header>

      <form action="/jobs" className="mb-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Tipo
          <select name="type" defaultValue={isJobType(type) ? type : ''} className="edit-button">
            <option value="">Todos</option>
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Estado
          <select
            name="status"
            defaultValue={isJobStatus(status) ? status : ''}
            className="edit-button"
          >
            <option value="">Todos</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="edit-button" type="submit">
          Filtrar
        </button>
        {(type || status) && (
          <Link className="edit-button" href="/jobs">
            Limpiar filtros
          </Link>
        )}
      </form>
      {items.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-muted-foreground text-sm">No hay trabajos que mostrar.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr className="border-b">
                  <th className="px-4 py-3 text-left font-medium">Tipo</th>
                  <th className="px-4 py-3 text-left font-medium">Estado</th>
                  <th className="px-4 py-3 text-left font-medium">Fecha</th>
                  <th className="px-4 py-3 text-left font-medium">Duración</th>
                  <th className="px-4 py-3 text-left font-medium">Progreso</th>
                  <th className="px-4 py-3 text-left font-medium">Detalles</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ job, studio }) => (
                  <JobRow key={job.id} job={job} studio={studio} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
});

function JobRow({
  job,
  studio,
}: {
  job: ReturnType<typeof publicJob>;
  studio: Awaited<ReturnType<ExportService['get']>> | null;
}) {
  const result = job.resultData;
  const media =
    result && typeof result === 'object'
      ? 'videoUrl' in result
        ? result.videoUrl
        : 'output_url' in result
          ? result.output_url
          : null
      : null;
  const output =
    studio?.artifacts.find((file) => file.name === 'video.mp4')?.url ??
    (typeof media === 'string' && media.startsWith('/api/studio/assets/') ? media : null);
  return (
    <tr className="border-b last:border-b-0">
      <td className="px-4 py-3">
        <span className="font-medium">{TYPE_LABELS[job.type]}</span>
      </td>
      <td className="px-4 py-3">
        <Badge variant={STATUS_VARIANTS[job.status]}>{STATUS_LABELS[job.status]}</Badge>
      </td>
      <td className="text-muted-foreground px-4 py-3">{formatDateTime(job.createdAt)}</td>
      <td className="text-muted-foreground px-4 py-3">
        {formatDuration(job.startedAt, job.completedAt)}
      </td>
      <td className="px-4 py-3">
        <ProgressCell progress={job.progress} status={job.status} />
      </td>
      <td className="text-muted-foreground max-w-md px-4 py-3">
        <div className="mb-1 flex flex-wrap gap-2">
          {studio && (
            <Link
              className="edit-button"
              href={'/designer/' + encodeURIComponent(studio.projectId)}
            >
              {job.status === 'failed' ? 'Revisar proyecto' : 'Abrir proyecto'}
            </Link>
          )}
          {output && (
            <a href={output} download className="edit-button">
              Descargar video
            </a>
          )}
        </div>
        {job.errorMessage ? (
          <span className="text-destructive line-clamp-2 text-xs">{job.errorMessage}</span>
        ) : (
          <span className="line-clamp-1 text-xs">{summarizeInput(job.inputData)}</span>
        )}
      </td>
    </tr>
  );
}

function ProgressCell({ progress, status }: { progress: number; status: JobStatus }) {
  if (status === 'completed') {
    return <span className="text-muted-foreground text-xs">100%</span>;
  }
  if (status === 'failed' || status === 'cancelled') {
    return <span className="text-muted-foreground text-xs">—</span>;
  }
  return (
    <div className="flex items-center gap-2">
      <div className="bg-muted h-1.5 w-24 overflow-hidden rounded-full">
        <div className="bg-primary h-full transition-all" style={{ width: `${progress}%` }} />
      </div>
      <span className="text-muted-foreground text-xs">{progress}%</span>
    </div>
  );
}

function formatDateTime(date: Date | null): string {
  if (!date) return '—';
  return new Date(date).toLocaleString(undefined, {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function formatDuration(start: Date | null, end: Date | null): string {
  if (!start || !end) return '—';
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (ms < 1000) return `${ms}ms`;
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  return `${min}m ${remSec}s`;
}

function summarizeInput(input: unknown): string {
  if (!input || typeof input !== 'object') return '—';
  const obj = input as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof obj.revision === 'string') parts.push('Revisión ' + obj.revision.slice(0, 8));
  if (typeof obj.template === 'string') parts.push(`template: ${obj.template}`);
  if (typeof obj.aspectRatio === 'string') parts.push(`ratio: ${obj.aspectRatio}`);
  if (typeof obj.language === 'string') parts.push(`lang: ${obj.language}`);
  if (typeof obj.subtitleCount === 'number') parts.push(`${obj.subtitleCount} segs`);
  if (typeof obj.transcriptLength === 'number') parts.push(`${obj.transcriptLength} chars`);
  return parts.join(' · ') || '—';
}

function isJobType(value: unknown): value is JobType {
  return (
    value === 'transcription' ||
    value === 'render' ||
    value === 'clip_creation' ||
    value === 'studio_export' ||
    value === 'analysis'
  );
}

function isJobStatus(value: unknown): value is JobStatus {
  return (
    value === 'pending' ||
    value === 'queued' ||
    value === 'processing' ||
    value === 'completed' ||
    value === 'failed' ||
    value === 'cancelling' ||
    value === 'cancelled'
  );
}
