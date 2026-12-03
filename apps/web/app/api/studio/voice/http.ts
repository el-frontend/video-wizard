import { requireAuth, UnauthorizedError } from '@/server/lib/auth';
import { ValidationError } from '@/server/lib/utils';
import { VoiceProblem } from '@/server/services/studio/voice/elevenlabs';

export { speech } from '@/server/services/studio/voice';
const headers = { 'Cache-Control': 'private, no-store' };

export async function voiceResponse<T>(request: Request, action: (owner: string) => Promise<T>) {
  try {
    const user = await requireAuth(request);
    return Response.json({ success: true, data: await action(user.id) }, { headers });
  } catch (error) {
    if (error instanceof UnauthorizedError)
      return Response.json(
        { success: false, error: 'Inicia sesión para usar la cabina de voz.' },
        { status: 401, headers }
      );
    if (error instanceof VoiceProblem || error instanceof ValidationError)
      return Response.json(
        { success: false, error: error.message },
        { status: error instanceof VoiceProblem ? error.status : 400, headers }
      );
    return Response.json(
      { success: false, error: 'No se pudo completar la operación de voz.' },
      { status: 500, headers }
    );
  }
}
