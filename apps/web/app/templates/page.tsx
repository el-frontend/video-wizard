import { redirect } from 'next/navigation';
import { editionHref } from '@/features/studio-libraries/catalog';
import { workspacePage } from '@/server/auth/page-policy';
import { LibraryBrowser } from '@/features/studio-libraries/components/library-browser';

export const metadata = { title: 'Plantillas · Video Wizard' };
export default workspacePage('/templates', async (user, { searchParams }) => {
  const { entry } = await searchParams;
  if (typeof entry === 'string' && entry) redirect(editionHref('template', entry));
  return <LibraryBrowser key={user.id} kind="template" ownerId={user.id} />;
});
