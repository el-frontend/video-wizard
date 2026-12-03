import { workspacePage } from '@/server/auth/page-policy';
import { AssetBrowser } from '@/features/studio-libraries/components/asset-browser';
import { mediaNames } from '@/features/studio-libraries/catalog';

export const metadata = { title: 'Recursos · Video Wizard' };
export default workspacePage('/assets', async (user, { searchParams }) => {
  const { media } = await searchParams;
  const filter = typeof media === 'string' && Object.hasOwn(mediaNames, media) ? media : '';
  return <AssetBrowser key={user.id + filter} initialMedia={filter} />;
});
