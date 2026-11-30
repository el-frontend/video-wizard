import { workspacePage } from '@/server/auth/page-policy';
import { VideoContainer } from '@/features/video/containers/video-container';

/**
 * Video Wizard Page
 *
 * Server component that renders the video processing feature
 */
export default workspacePage('/video-wizard', async (user, { searchParams }) => {
  const { review } = await searchParams;
  return <VideoContainer ownerId={user.id} reviewOnly={review === 'shorts'} />;
});
