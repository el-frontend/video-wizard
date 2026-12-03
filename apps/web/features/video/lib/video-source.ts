import type { AssetDescriptor } from '@workspace/video-project';
import { registerSource } from '@/features/studio-shorts/lib/api';
import type { VideoInputMode } from '../types';
import { isYouTubeUrl } from './youtube';

export type LibraryVideo = Pick<AssetDescriptor, 'id' | 'name'>;

interface SourceSelection {
  inputMode: VideoInputMode;
  file: File | null;
  youtubeUrl: string;
  libraryVideo: LibraryVideo | null;
}

export function hasVideoSource({ inputMode, file, youtubeUrl, libraryVideo }: SourceSelection) {
  if (inputMode === 'library') return !!libraryVideo;
  return inputMode === 'file' ? !!file : isYouTubeUrl(youtubeUrl);
}

export async function selectedVideo(
  { inputMode, file, youtubeUrl, libraryVideo }: SourceSelection,
  signal: AbortSignal
): Promise<LibraryVideo> {
  signal.throwIfAborted();
  if (inputMode === 'library' && libraryVideo) return libraryVideo;
  if (inputMode === 'file' && file) return registerSource(file, signal);
  if (inputMode === 'youtube' && isYouTubeUrl(youtubeUrl))
    return registerSource(youtubeUrl, signal);
  throw new Error('Selecciona un vídeo de origen.');
}
