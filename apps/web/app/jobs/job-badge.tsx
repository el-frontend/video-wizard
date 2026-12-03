import type { JobStatus } from '@/server/services/job-history-service';
import { jobStates } from './job-presentation';

export function JobBadge({ status }: { status: JobStatus }) {
  return (
    <span
      className="production-tag"
      data-tone={status === 'failed' ? 'error' : status === 'completed' ? undefined : 'warm'}
    >
      {jobStates[status]}
    </span>
  );
}
