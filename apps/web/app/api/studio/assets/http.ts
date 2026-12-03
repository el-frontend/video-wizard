import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { NextResponse } from 'next/server';

import { db } from '@/server/db';
import { requireAuth, UnauthorizedError } from '@/server/lib/auth';
import { ValidationError } from '@/server/lib/utils';
import { AssetNotFoundError, AssetService } from '@/server/services/studio/asset-service';

export const assetService = new AssetService(db);

export async function assetResponse(
  request: Request,
  action: (ownerId: string) => Promise<Response>
) {
  try {
    return await action((await requireAuth(request)).id);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json(
        { success: false, error: 'Inicia sesión para acceder a los recursos.' },
        { status: 401 }
      );
    }
    if (error instanceof ValidationError || error instanceof AssetNotFoundError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error instanceof ValidationError ? 400 : 404 }
      );
    }
    console.error('Studio asset request failed:', error);
    return NextResponse.json(
      { success: false, error: 'No se pudo completar la operación del recurso.' },
      { status: 500 }
    );
  }
}

export function uploadBody(request: Request) {
  const mediaType = request.headers.get('content-type');
  const encodedName = request.headers.get('x-studio-filename');
  if (!request.body || !mediaType || !encodedName) {
    throw new ValidationError('Envía los bytes del archivo, su nombre y su tipo.');
  }
  let filename: string;
  try {
    filename = decodeURIComponent(encodedName);
  } catch {
    throw new ValidationError('El nombre del archivo no está codificado correctamente.');
  }
  return { stream: request.body as NodeReadableStream<Uint8Array>, filename, mediaType };
}
