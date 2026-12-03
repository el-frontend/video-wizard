import { redirect } from 'next/navigation';
import { editionHref } from '@/features/studio-libraries/catalog';
import { workspacePage } from '@/server/auth/page-policy';
import { LibraryBrowser } from '@/features/studio-libraries/components/library-browser';

export const metadata = { title: 'Componentes · Video Wizard' };
export default workspacePage('/components', async (user, { searchParams }) => {
  const { entry } = await searchParams;
  if (typeof entry === 'string' && entry) redirect(editionHref('component', entry));
  return <LibraryBrowser key={user.id} kind="component" ownerId={user.id} />;
});
