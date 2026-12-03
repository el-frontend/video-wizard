import { workspacePage } from '@/server/auth/page-policy';
import { LibraryBrowser } from '@/features/studio-libraries/components/library-browser';

export const metadata = { title: 'Componentes · Video Wizard' };
export default workspacePage('/components/[id]', async (user, { params, searchParams }) => {
  const { id } = await params;
  const query = await searchParams;
  const version = Number(query.version);
  return (
    <LibraryBrowser
      key={JSON.stringify([user.id, id, query.stored, query.version])}
      kind="component"
      ownerId={user.id}
      initialId={id}
      stored={query.stored === '1'}
      initialVersion={Number.isSafeInteger(version) && version > 0 ? version : undefined}
    />
  );
});
