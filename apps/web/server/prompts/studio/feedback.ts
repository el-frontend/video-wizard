import type { CompanionRequest } from '@workspace/video-project';
import { componentInstruction } from './component';
import { storyboardInstruction } from './storyboard';
import { voiceInstruction } from './voice';
export function instructionFor(request: CompanionRequest) {
  const task = {
    feedback:
      'Confirma la edición con el usuario y cambia solo el texto seleccionado mediante feedback.',
    component: componentInstruction,
    storyboard: storyboardInstruction,
    voice: voiceInstruction,
    shorts:
      'Lee la fuente medida y su transcripción mediante source. Propón intervalos enteros del video de origen mediante ranges. El usuario revisa e importa la selección en Shorts.',
  }[request.kind];
  return (
    'Usa node scripts/local-studio.mjs companion action ' +
    request.id +
    ' read para leer la revisión actual. Mantén la base fijada y opera por este cliente local autorizado. ' +
    (request.creative
      ? 'Este mensaje viene del chat creativo de Video Wizard. Responde en el idioma del creador. Si pide ideas o guion, responde con texto. Solo prepara una propuesta si pide crear o cambiar una composición. Lee el historial con la acción creative-history o studio_read_creative_chat por MCP. Para devolver el resultado al mismo proyecto, usa creative-reply con un archivo JSON privado {id: UUID, message: texto}, o studio_reply_creative_chat. Hazlo antes de cerrar la solicitud. Usa creative-upload para registrar medios generados localmente. '
      : '') +
    (request.creative ? 'Si el usuario pide una composición, ' + task : task) +
    ' Registra el resultado mediante status. La aceptación en cola no aprueba aplicar cambios.'
  );
}
