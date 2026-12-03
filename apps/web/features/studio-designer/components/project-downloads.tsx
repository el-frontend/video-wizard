import { useState } from 'react';
import { ArrowDownToLine } from 'lucide-react';
import type { ProjectDraft } from '@workspace/video-project';
import { sceneText } from './document-comparison';
import { serializeProjectCaptions } from '../lib/caption-files';

export function ProjectDownloads({
  document: draft,
  scriptOnly = false,
}: {
  document: ProjectDraft;
  scriptOnly?: boolean;
}) {
  const [error, setError] = useState('');
  function download(format: 'txt' | 'srt' | 'vtt') {
    setError('');
    try {
      const body =
        format === 'txt'
          ? [
              draft.title,
              ...draft.scenes.map((s, i) =>
                [s.editorial?.headline || 'Escena ' + (i + 1), sceneText(s)]
                  .filter(Boolean)
                  .join('\n')
              ),
            ].join('\n\n') + '\n'
          : serializeProjectCaptions(draft, format);
      const url = URL.createObjectURL(
        new Blob([body], {
          type: format === 'vtt' ? 'text/vtt;charset=utf-8' : 'text/plain;charset=utf-8',
        })
      );
      const link = window.document.createElement('a');
      link.href = url;
      link.download =
        (draft.title
          .replace(/[<>:"/\\|?*]/gu, ' ')
          .trim()
          .slice(0, 100) || 'proyecto') +
        '.' +
        format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo preparar el archivo.');
    }
  }
  const captions = draft.scenes.some((s) =>
    s.layers.some((l) => l.type === 'captions' && l.visible && l.cues.length)
  );
  return (
    <div className="cb-downloads">
      <div className="cb-editor-actions">
        <button
          className="studio-secondary"
          type="button"
          disabled={!draft.scenes.length}
          onClick={() => download('txt')}
        >
          <ArrowDownToLine size={15} />
          {scriptOnly ? 'Descargar guion' : 'Guion TXT'}
        </button>
        {!scriptOnly &&
          (['srt', 'vtt'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className="studio-secondary"
              disabled={!captions}
              onClick={() => download(f)}
            >
              <ArrowDownToLine size={15} />
              {f === 'srt' ? 'Subtítulos SRT' : 'WebVTT'}
            </button>
          ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
