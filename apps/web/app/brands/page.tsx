import { redirect } from 'next/navigation';
import { editionHref } from '@/features/studio-libraries/catalog';
import { workspacePage } from '@/server/auth/page-policy';
import { LibraryBrowser } from '@/features/studio-libraries/components/library-browser';

export const metadata = { title: 'Marcas · Video Wizard' };
export default workspacePage('/brands', async (user, { searchParams }) => {
  const { entry } = await searchParams;
  if (typeof entry === 'string' && entry) redirect(editionHref('brand', entry));
  return <LibraryBrowser key={user.id} kind="brand" ownerId={user.id} />;
});
