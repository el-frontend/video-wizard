import { localToken, requests, type RequestContext } from '../../../../../../companion/http';
import { studioResponse } from '../../../../../http';
import { uploadBody } from '../../../../../../assets/http';

export const runtime = 'nodejs';

export function POST(request: Request, { params }: RequestContext) {
  return studioResponse(async () => {
    const { id, requestId } = await params;
    return requests.creativeUpload(localToken(request, 'attempt'), id, requestId, () =>
      uploadBody(request)
    );
  }, 201);
}
