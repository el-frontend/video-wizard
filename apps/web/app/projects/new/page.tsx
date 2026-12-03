import { workspacePage } from '@/server/auth/page-policy';
import { CreateProject } from '@/features/studio-projects/components/create-project';

export const metadata = { title: 'Nuevo proyecto · Video Wizard' };
export default workspacePage('/projects/new', (user) => <CreateProject ownerId={user.id} />);
