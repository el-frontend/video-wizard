import { libraryService } from '../../../../http';
import { templateService } from '../../../../../templates/service';
import { readJson } from '../../../../../projects/http';
import { engineResponse } from '../../../../../projects/studio-render-http';
import {
  releaseLibraryPreview,
  startLibraryPreview,
} from '@/server/services/studio/library-preview-service';

type Context = { params: Promise<{ kind: string; id: string; version: string }> };

export function POST(request: Request, { params }: Context) {
  return engineResponse(request, async (owner) =>
    startLibraryPreview(
      owner,
      await params,
      await readJson(request),
      libraryService,
      templateService,
      request.signal
    )
  );
}

export function DELETE(request: Request) {
  return engineResponse(request, (owner) =>
    releaseLibraryPreview(owner, new URL(request.url).searchParams.get('instance'))
  );
}
