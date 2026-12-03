import { readJson } from '../../projects/http';
import { speech, voiceResponse } from '../http';
export const GET = (request: Request) =>
  voiceResponse(request, (owner) => speech.connection(owner));
export const PUT = (request: Request) =>
  voiceResponse(request, async (owner) => speech.connect(owner, await readJson(request)));
export const DELETE = (request: Request) =>
  voiceResponse(request, (owner) => speech.disconnect(owner));
