import { workspacePage } from '@/server/auth/page-policy';
import { speech } from '@/server/services/studio/voice';
import { VoiceGenerator } from '@/features/studio-voice/voice-generator';

export const metadata = { title: 'Cabina de voz · Video Wizard' };
export default workspacePage('/herramientas/voz', async (user) => {
  const [connection, clips] = await Promise.all([
    speech.connection(user.id),
    speech.recent(user.id),
  ]);
  return <VoiceGenerator connected={connection.connected} initialClips={clips} />;
});
