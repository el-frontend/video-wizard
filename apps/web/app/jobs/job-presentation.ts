import type { Job, JobStatus, JobType } from '@/server/services/job-history-service';
import { storedExport } from '@/server/services/studio/export-service';

export const jobTypes: Record<JobType, string> = {
  transcription: 'Transcripción',
  render: 'Vídeo subtitulado',
  clip_creation: 'Recorte',
  analysis: 'Análisis',
  studio_export: 'Exportación de Studio',
};

export const jobStates: Record<JobStatus, string> = {
  pending: 'Pendiente',
  queued: 'En cola',
  processing: 'En curso',
  completed: 'Completado',
  failed: 'Fallido',
  cancelled: 'Cancelado',
  cancelling: 'Cancelando',
};

export function jobTitle(job: Job) {
  if (job.type === 'studio_export') return storedExport(job).snapshot.document.title;
  return jobTypes[job.type] + ' · ' + job.id.slice(0, 8);
}

export function jobDate(date: Date) {
  return date.toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isActiveJob(status: JobStatus) {
  return ['pending', 'queued', 'processing', 'cancelling'].includes(status);
}
