'use client';

import { VideoComposition } from '@/remotion/compositions/VideoComposition';
import { REMOTION_CONFIG } from '@/remotion/config';
import { durationFrames } from '@/features/video/lib/legacy-timing';
import { SubtitleTemplateSelector } from '@/features/video/components/subtitle-template-selector';
import type { CaptionTemplate, SubtitleSegment } from '@/remotion/types';
import { Player } from '@remotion/player';
import { useState } from 'react';

export function VideoEditorPreview({
  videoUrl,
  sourceDurationMs,
  subtitles,
  initialTemplate = 'default',
  onTemplateChange,
  className,
}: {
  videoUrl: string;
  sourceDurationMs: number;
  subtitles: SubtitleSegment[];
  initialTemplate?: CaptionTemplate;
  onTemplateChange?: (template: CaptionTemplate) => void;
  className?: string;
}) {
  const [template, setTemplate] = useState<CaptionTemplate>(initialTemplate);
  return (
    <div className={'production-stack ' + (className ?? '')}>
      <div className="production-player">
        <div className="production-player-inner aspect-[9/16]" data-ratio="9:16">
          <Player
            component={VideoComposition}
            inputProps={{ videoUrl, subtitles, template, backgroundColor: '#000000' }}
            durationInFrames={durationFrames(sourceDurationMs, REMOTION_CONFIG.DEFAULT_FPS)}
            fps={REMOTION_CONFIG.DEFAULT_FPS}
            compositionWidth={REMOTION_CONFIG.DEFAULT_WIDTH}
            compositionHeight={REMOTION_CONFIG.DEFAULT_HEIGHT}
            style={{ width: '100%', height: '100%' }}
            controls
            loop
          />
        </div>
      </div>
      <SubtitleTemplateSelector
        value={template}
        onValueChange={(value) => {
          setTemplate(value);
          onTemplateChange?.(value);
        }}
      />
    </div>
  );
}
