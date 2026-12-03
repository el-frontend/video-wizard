import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ImportSource } from '@/features/studio-projects/components/import-source';
import { VideoEditorContainer } from '@/features/video/containers/editor-container';
import { VideoHeader } from '@/features/video/components/video-header';
import { workspacePage } from '@/server/auth/page-policy';
import { editorMedia } from '@/server/services/owned-media-service';
import { ValidationError } from '@/server/lib/utils';
import { AssetNotFoundError } from '@/server/services/studio/asset-service';

export const metadata = { title: 'Editor de clips · Video Wizard' };

export default workspacePage('/editor/[id]', async (user, { params }) => {
  try {
    const jobId = (await params).id!;
    const media = await editorMedia(user.id, jobId);
    return (
      <div className="cb-production">
        <VideoHeader
          title="Editor de clips"
          description={'Trabajo de vídeo · ' + jobId.slice(0, 8)}
        >
          <ImportSource owner={user.id} kind="legacy-job" sources={[jobId]} />
          <Link className="production-secondary" href={'/jobs/' + jobId}>
            Ver trabajo
          </Link>
        </VideoHeader>
        <VideoEditorContainer {...media} />
      </div>
    );
  } catch (error) {
    if (error instanceof AssetNotFoundError) notFound();
    if (error instanceof ValidationError)
      return (
        <div className="cb-production production-stack">
          <p className="production-alert">{error.message}</p>
          <Link className="production-link" href="/subtitle-generator#material">
            Importar vídeo
          </Link>
        </div>
      );
    throw error;
  }
});
