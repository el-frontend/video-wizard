import { workspacePage } from '@/server/auth/page-policy';
import { speech } from '@/server/services/studio/voice';
import { VoiceConnection } from '@/features/studio-voice/voice-connection';

export const metadata = { title: 'Ajustes de cuenta · Cabina' };
export default workspacePage('/settings', async (user) => (
  <VoiceConnection initialConnected={(await speech.connection(user.id)).connected} />
));
