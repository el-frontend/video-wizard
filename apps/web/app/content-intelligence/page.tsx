import { workspacePage } from '@/server/auth/page-policy';
import ContentIntelligence from './content-intelligence';

export const metadata = { title: 'Análisis de texto · Video Wizard' };

export default workspacePage('/content-intelligence', () => (
  <ContentIntelligence analysisAvailable={!!process.env.OPENAI_API_KEY?.trim()} />
));
