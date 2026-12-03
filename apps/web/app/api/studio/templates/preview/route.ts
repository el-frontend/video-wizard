import { engineResponse } from '../../projects/studio-render-http';
import { readJson } from '../../projects/http';
import { templateService } from '../service';
import {
  releaseLibraryPreview,
  startTemplateDraftPreview,
} from '@/server/services/studio/library-preview-service';

export function POST(request: Request) {
  return engineResponse(request, async (owner) =>
    startTemplateDraftPreview(owner, await readJson(request), templateService, request.signal)
  );
}

export function DELETE(request: Request) {
  return engineResponse(request, (owner) =>
    releaseLibraryPreview(owner, new URL(request.url).searchParams.get('instance'))
  );
}
