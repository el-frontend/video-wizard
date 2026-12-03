import type { ProjectDraft, Scene } from '@workspace/video-project';
import { timeLabel } from '@/features/studio-projects/project-labels';

export function sceneText(scene: Scene) {
  return (
    scene.editorial?.narration ||
    scene.layers
      .flatMap((l) =>
        l.type === 'text' ? [l.text] : l.type === 'captions' ? l.cues.map((c) => c.text) : []
      )
      .filter(Boolean)
      .join('\n')
  );
}

function DocumentSheet({
  document,
  label,
  revised,
}: {
  document: ProjectDraft;
  label: string;
  revised?: boolean;
}) {
  return (
    <article className={'cb-document-sheet' + (revised ? ' cb-revised-sheet' : '')}>
      <p className="cb-caption">{label}</p>
      <h2>{document.title}</h2>
      <small>
        {document.canvas.width} × {document.canvas.height} · {timeLabel(document.durationMs)}
      </small>
      <ol>
        {document.scenes.map((s, i) => (
          <li key={s.id}>
            <strong>{s.editorial?.headline || 'Escena ' + (i + 1)}</strong>
            {sceneText(s) && <blockquote>{sceneText(s)}</blockquote>}
            <small>
              {timeLabel(s.durationMs)} · {s.layers.length}{' '}
              {s.layers.length === 1 ? 'capa' : 'capas'}
            </small>
          </li>
        ))}
      </ol>
      {!document.scenes.length && <p>Sin escenas.</p>}
    </article>
  );
}
export function DocumentComparison({
  base,
  next,
  before = 'Revisión base',
  after = 'Borrador del diseñador',
}: {
  base: ProjectDraft;
  next: ProjectDraft;
  before?: string;
  after?: string;
}) {
  return (
    <div className="cb-doc-comparison">
      <DocumentSheet label={before} document={base} />
      <DocumentSheet label={after} document={next} revised />
    </div>
  );
}
