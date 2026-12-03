import { speech, voiceResponse } from '../http';
export const GET = (request: Request) =>
  voiceResponse(request, (owner) =>
    speech.voices(owner, new URL(request.url).searchParams.get('cursor'))
  );
