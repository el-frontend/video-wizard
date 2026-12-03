'use client';

import { useState } from 'react';
import type { ContentAnalysis, ViralClip } from '@/server/types/content-analysis';
import { formatTimestamp } from '../lib/utils';

export function AnalysisResults({
  analysis,
  onClipSelect,
}: {
  analysis: ContentAnalysis;
  onClipSelect?: (clip: ViralClip) => void;
}) {
  const [notice, setNotice] = useState('');
  async function copy(hook: string) {
    try {
      await navigator.clipboard.writeText(hook);
      setNotice('Gancho copiado.');
    } catch {
      setNotice('Selecciona el texto del gancho para copiarlo.');
    }
  }
  return (
    <div className="production-stack">
      <p className="production-note">{analysis.analysis_summary}</p>
      <ul className="production-list">
        {analysis.clips.map((clip, index) => (
          <li className="production-excerpt" key={index} style={{ display: 'block' }}>
            <div className="production-between">
              <span className="production-time">
                {formatTimestamp(clip.start_time)} – {formatTimestamp(clip.end_time)}
              </span>
              <span className="production-tag">{clip.viral_score}/100</span>
            </div>
            <blockquote>{clip.hook}</blockquote>
            <p>{clip.summary}</p>
            {clip.conclusion && <p className="production-note">Cierre · {clip.conclusion}</p>}
            <div className="production-actions">
              {clip.hook && (
                <button
                  className="production-link"
                  type="button"
                  onClick={() => void copy(clip.hook)}
                >
                  Copiar gancho
                </button>
              )}
              {onClipSelect && (
                <button
                  className="production-link"
                  type="button"
                  onClick={() => onClipSelect(clip)}
                >
                  Seleccionar fragmento
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {notice && (
        <p role="status" className="production-note">
          {notice}
        </p>
      )}
    </div>
  );
}
