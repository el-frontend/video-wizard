import { workspacePage } from '@/server/auth/page-policy';
import { AssetBrowser } from '@/features/studio-libraries/components/library-browser';

export const metadata = { title: 'Biblioteca · Video Wizard' };
export default workspacePage('/library', () => <AssetBrowser />);
