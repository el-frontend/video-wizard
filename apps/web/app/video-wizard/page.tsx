import { workspacePage } from '@/server/auth/page-policy';
import { VideoContainer } from '@/features/video/containers/video-container';

export const metadata = { title: 'Análisis de vídeo · Video Wizard' };

export default workspacePage('/video-wizard', async (user, { searchParams }) => {
  const { review } = await searchParams;
  return (
    <VideoContainer
      ownerId={user.id}
      reviewOnly={review === 'shorts'}
      analysisAvailable={!!process.env.OPENAI_API_KEY?.trim()}
    />
  );
});
