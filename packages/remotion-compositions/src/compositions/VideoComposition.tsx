import {
  AbsoluteFill,
  Audio,
  cancelRender,
  Img,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { VideoCompositionProps } from '../types';
import { CaptionOverlay } from './CaptionOverlay';

/**
 * Video Composition Component
 *
 * Main composition that renders:
 * 1. Video background layer (source video)
 * 2. Caption overlay layer (synchronized subtitles)
 */
export const VideoComposition: React.FC<
  VideoCompositionProps & {
    captionOffsetSeconds?: number;
    frameUrl?: string;
    sourceHasAudio?: boolean;
  }
> = ({
  videoUrl,
  frameUrl,
  sourceHasAudio,
  subtitles,
  captionOffsetSeconds,
  template,
  language = 'en',
  backgroundColor = '#000000',
  brandKit,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Calculate current time in seconds
  const currentTime = frame / fps;

  const videoStyle = { width: '100%', height: '100%', objectFit: 'cover' as const };

  return (
    <AbsoluteFill style={{ backgroundColor }}>
      {/* Layer 1: Video Background */}
      <Sequence from={0}>
        <AbsoluteFill>
          {frameUrl ? (
            <>
              <Img
                src={frameUrl + '/' + currentTime}
                style={videoStyle}
                maxRetries={0}
                onError={() => cancelRender(Error('No se pudo decodificar el fotograma.'))}
              />
              {sourceHasAudio !== false && <Audio src={videoUrl} />}
            </>
          ) : (
            <OffthreadVideo src={videoUrl} style={videoStyle} />
          )}
        </AbsoluteFill>
      </Sequence>

      {/* Layer 2: Caption Overlay */}
      <Sequence from={0}>
        <CaptionOverlay
          subtitles={subtitles}
          currentTime={currentTime}
          captionOffsetSeconds={captionOffsetSeconds}
          template={template}
          language={language}
          brandKit={brandKit}
        />
      </Sequence>
    </AbsoluteFill>
  );
};
