import { workspacePage } from '@/server/auth/page-policy';
import { SubtitleGeneratorContainer } from '@/features/video/containers/subtitle-generator-container';

export const metadata = { title: 'Generador de subtítulos · Video Wizard' };

export default workspacePage('/subtitle-generator', (user) => (
  <SubtitleGeneratorContainer ownerId={user.id} />
));
