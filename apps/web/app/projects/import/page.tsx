import { workspacePage } from '@/server/auth/page-policy';
import { jobHistoryService } from '@/server/services/job-history-service';
import { publicJob } from '@/server/services/owned-media-service';
import { registeredSources } from '@/server/services/studio/import-registry';
import { ProjectImport } from '@/features/studio-projects/components/project-import';

export const metadata = { title: 'Importar proyecto · Video Wizard' };

export default workspacePage('/projects/import', async (user, { searchParams }) => {
  const requested = Number((await searchParams).page);
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested < 100000 ? requested : 1;
  const limit = 20;
  const types = {
    render: 'Render',
    transcription: 'Transcripción',
    clip_creation: 'Recorte',
  } as const;
  const [sources, ...groups] = await Promise.all([
    registeredSources(),
    ...(['render', 'transcription', 'clip_creation'] as const).map((type) =>
      jobHistoryService.listByUser(user.id, {
        type,
        status: 'completed',
        offset: (page - 1) * limit,
        limit: limit + 1,
      })
    ),
  ]);
  const jobs = groups
    .flatMap((group) => group.slice(0, limit))
    .filter((job) => publicJob(job).resultData)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const date = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' });
  return (
    <ProjectImport
      ownerId={user.id}
      page={page}
      hasMore={groups.some((group) => group.length > limit)}
      motion={Object.fromEntries(
        sources.filter((s) => s.ownerId === user.id).map((s) => [s.sourceId, s.slug])
      )}
      jobs={Object.fromEntries(
        jobs.map((j) => [
          j.id,
          [types[j.type as keyof typeof types], date.format(j.createdAt), j.id.slice(0, 8)].join(
            ' · '
          ),
        ])
      )}
    />
  );
});
