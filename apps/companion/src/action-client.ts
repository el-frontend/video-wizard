import {
  CreativeMessageSchema,
  ProposalDeliverySchema,
  type ProposalDelivery,
} from '@workspace/video-project';
import { basename, join } from 'node:path';
import { constants } from 'node:fs';
import { open, readFile, realpath } from 'node:fs/promises';
import { z } from 'zod';
import { StudioApi } from './api-client';
import { GrantSchema } from './request-dispatcher';
import { privateJson } from './private-files';
async function loadAction(directory: string, id: string) {
  const saved = z
    .strictObject({ origin: z.string(), grant: GrantSchema })
    .parse(await privateJson(join(directory, 'attempts', z.uuid().parse(id) + '.json')));
  const { grant } = saved,
    r = grant.request;
  if (id !== r.id) throw Error('Intento no válido.');
  const api = new StudioApi(saved.origin),
    project = '/api/studio/projects/' + r.projectId,
    request = project + '/requests/' + id;
  return { api, project, request, grant };
}

export async function getRequestContext(directory: string, id: string) {
  const { api, project, grant } = await loadAction(directory, id);
  await api.call('GET', project, grant.token);
  const {
    id: requestId,
    projectId,
    baseRevision,
    engine,
    kind,
    message,
    selection,
    creative,
  } = grant.request;
  return {
    requestId,
    projectId,
    baseRevision,
    engine,
    kind,
    message,
    selection,
    ...(creative && { creative }),
  };
}

type CreativeProposal =
  | Omit<Extract<ProposalDelivery, { kind: 'component' }>, 'requestId' | 'baseRevision' | 'engine'>
  | Omit<
      Extract<ProposalDelivery, { kind: 'storyboard' }>,
      'requestId' | 'baseRevision' | 'engine'
    >;

export async function stageCreativeProposal(
  directory: string,
  id: string,
  input: CreativeProposal
) {
  const { api, project, grant } = await loadAction(directory, id);
  const { request } = grant;
  if (request.kind !== input.kind) {
    throw Error('The configured Studio request does not authorize this proposal kind.');
  }
  const delivery = ProposalDeliverySchema.parse({
    ...input,
    requestId: request.id,
    baseRevision: request.baseRevision,
    engine: request.engine,
  });
  return api.call('POST', project + '/proposals', grant.token, delivery);
}

export async function replyCreativeChat(directory: string, id: string, input: unknown) {
  const { api, request, grant } = await loadAction(directory, id);
  return api.call('POST', request + '/creative', grant.token, CreativeMessageSchema.parse(input));
}

export async function uploadStagedCreativeAsset(directory: string, id: string, name: string) {
  if (basename(name) !== name || /[\\/]/.test(name))
    throw Error('Indica solo el nombre del archivo.');
  const folder = join(directory, 'creative-uploads', z.uuid().parse(id));
  if ((await realpath(folder)) !== folder) throw Error('El directorio de carga no es válido.');
  return uploadCreativeAsset(directory, id, join(folder, name));
}

export async function uploadCreativeAsset(directory: string, id: string, file: string) {
  const types: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    webm: 'video/webm',
  };
  const filename = basename(file);
  const mediaType = types[filename.split('.').pop()?.toLowerCase() ?? ''];
  if (!mediaType) throw Error('Tipo de recurso no compatible.');
  const { api, request, grant } = await loadAction(directory, id);
  if (!grant.request.creative) throw Error('La solicitud no autoriza recursos creativos.');
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size === 0 || info.size > 50 * 1024 * 1024) {
      throw Error('Selecciona un archivo local de hasta 50 MiB.');
    }
    const bytes = Buffer.alloc(info.size);
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    if (bytesRead !== bytes.length) throw Error('El archivo cambió durante la lectura.');
    return await api.call('POST', request + '/creative/assets', grant.token, bytes, {
      'Content-Type': mediaType,
      'X-Studio-Filename': encodeURIComponent(filename),
    });
  } finally {
    await handle.close();
  }
}

export async function runAction(
  directory: string,
  id: string,
  operation: string,
  file?: string,
  approved = false
) {
  if (operation === 'creative-reply' || operation === 'creative-upload') {
    if (!file) throw Error('La operación requiere --file.');
    return operation === 'creative-reply'
      ? replyCreativeChat(directory, id, await privateJson(file))
      : uploadCreativeAsset(directory, id, file);
  }
  const { api, project, request, grant } = await loadAction(directory, id);
  if (operation === 'creative-history') return api.call('GET', request + '/creative', grant.token);
  if (operation === 'source') return api.call('GET', request + '/ranges', grant.token);
  if (operation === 'read') return api.call('GET', project, grant.token);
  if (operation === 'begin-voice') {
    if (!approved)
      throw Error(
        'Confirma el perfil, el texto y una sola generación en el chat y usa --approved.'
      );
    return api.call('POST', request + '/generation', grant.token);
  }
  if (!file) throw Error('La operación requiere --file.');
  if (operation === 'upload') {
    const ext = basename(file).split('.').pop()?.toLowerCase() ?? '';
    const type: Record<string, string> = {
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      m4a: 'audio/mp4',
      ogg: 'audio/ogg',
      flac: 'audio/flac',
      webm: 'audio/webm',
    };
    if (!type[ext]) throw Error('Tipo de audio no válido.');
    return api.call('POST', '/api/studio/assets', grant.token, await readFile(file), {
      'Content-Type': type[ext],
      'X-Studio-Filename': encodeURIComponent(basename(file)),
    });
  }
  const data = await privateJson(file);
  if (operation === 'feedback' || operation === 'audio') {
    if (!approved) throw Error('Confirma el cambio en la conversación y usa --approved.');
    return api.call(
      operation === 'audio' ? 'POST' : 'PUT',
      project + (operation === 'audio' ? '/audio' : ''),
      grant.token,
      data
    );
  }
  if (operation === 'proposal') return api.call('POST', project + '/proposals', grant.token, data);
  if (operation === 'ranges' || operation === 'status')
    return api.call('POST', request + '/' + operation, grant.token, data);
  throw Error('Acción desconocida.');
}
