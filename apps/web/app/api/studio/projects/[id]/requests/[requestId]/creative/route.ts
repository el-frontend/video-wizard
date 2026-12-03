import { localToken, requests, type RequestContext } from '../../../../../companion/http';
import { readJson, studioResponse } from '../../../../http';

export function GET(request: Request, { params }: RequestContext) {
  return studioResponse(async () => {
    const { id, requestId } = await params;
    return requests.creativeHistory(localToken(request, 'attempt'), id, requestId);
  });
}

export function POST(request: Request, { params }: RequestContext) {
  return studioResponse(async () => {
    const { id, requestId } = await params;
    const token = localToken(request, 'attempt');
    return requests.creativeReply(token, id, requestId, () => readJson(request));
  }, 201);
}
