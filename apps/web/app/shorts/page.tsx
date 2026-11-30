import { workspacePage } from '@/server/auth/page-policy';
import { ShortsWorkspace } from '@/features/studio-shorts/components/shorts-workspace';
export const metadata = { title: 'Shorts · Video Wizard' };
export default workspacePage('/shorts', async (user, { searchParams }) => {
  const { source } = await searchParams;
  const sourceId = typeof source === 'string' ? source : undefined;
  return (
    <ShortsWorkspace
      key={user.id + (sourceId ?? '')}
      ownerId={user.id}
      sourceId={sourceId}
      analysisAvailable={!!process.env.OPENAI_API_KEY}
    />
  );
});
