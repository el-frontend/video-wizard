import { readJson } from '../../projects/http';
import { speech, voiceResponse } from '../http';
export const GET = (request: Request) => voiceResponse(request, (owner) => speech.recent(owner));
export const POST = (request: Request) =>
  voiceResponse(request, async (owner) => speech.generate(owner, await readJson(request)));
