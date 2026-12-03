import { redirect } from 'next/navigation';
import { editionHref } from '@/features/studio-libraries/catalog';
import { workspacePage } from '@/server/auth/page-policy';
import { LibraryBrowser } from '@/features/studio-libraries/components/library-browser';

export const metadata = { title: 'Estilos · Video Wizard' };
export default workspacePage('/styles', async (user, { searchParams }) => {
  const { entry } = await searchParams;
  if (typeof entry === 'string' && entry) redirect(editionHref('style', entry));
  return <LibraryBrowser key={user.id} kind="style" ownerId={user.id} />;
});
