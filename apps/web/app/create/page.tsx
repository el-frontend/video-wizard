import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { workspacePage } from '@/server/auth/page-policy';
import { db } from '@/server/db';
import {
  CreativeStudio,
  NewCreativeChat,
} from '@/features/studio-creative/components/creative-studio';
import { CreativeChatService } from '@/server/services/studio/creative-chat-service';
import { ProjectNotFoundError, ProjectService } from '@/server/services/studio/project-service';

export const metadata: Metadata = { title: 'Chat creativo · Video Wizard' };

export default workspacePage('/create', async (user, { searchParams }) => {
  const { project, view, proposal } = await searchParams;
  const connection = {
    origin: process.env.STUDIO_COMPANION_ORIGIN || 'http://localhost:3000',
    tunnel: process.env.STUDIO_COMPANION_TUNNEL || undefined,
  };
  if (project === undefined)
    return <NewCreativeChat key="new" ownerId={user.id} voice={view === 'voice'} />;
  if (typeof project !== 'string') notFound();
  try {
    const [record, history] = await Promise.all([
      new ProjectService(db).get(user.id, project),
      new CreativeChatService(db).list(user.id, project),
    ]);
    if (record.importContext?.mode === 'original') notFound();
    return (
      <CreativeStudio
        key={project}
        ownerId={user.id}
        connection={connection}
        view={view === 'session' || view === 'proposal' || view === 'voice' ? view : 'chat'}
        proposal={
          typeof proposal === 'string' && /^[a-f\d-]{36}$/i.test(proposal) ? proposal : undefined
        }
        initial={record}
        initialHistory={history}
      />
    );
  } catch (error) {
    if (error instanceof ProjectNotFoundError) notFound();
    throw error;
  }
});
