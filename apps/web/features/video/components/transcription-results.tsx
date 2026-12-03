import { formatTranscriptForAI } from '../lib/utils';
import type { TranscriptionResult } from '../types';

export function TranscriptionResults({ transcription }: { transcription: TranscriptionResult }) {
  return (
    <details className="production-detail">
      <summary>Transcripción · {transcription.segment_count} segmentos</summary>
      <p className="production-transcript">{formatTranscriptForAI(transcription.segments)}</p>
    </details>
  );
}
