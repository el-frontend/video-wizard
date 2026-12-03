import { transcribeVoiceNote } from '@/server/services/studio/voice-note-service';
import { projectResponse } from '../projects/http';

export function POST(request: Request) {
  return projectResponse(request, (owner) =>
    transcribeVoiceNote(owner, request.body, request.headers.get('content-type'), request.signal)
  );
}
