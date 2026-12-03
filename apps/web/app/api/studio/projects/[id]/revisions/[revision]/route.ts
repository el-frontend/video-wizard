import { projectResponse, projectService } from '../../../http';

export function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; revision: string }> }
) {
  return projectResponse(request, async (owner) => {
    const { id, revision } = await params;
    return projectService.getRevision(owner, id, revision);
  });
}
