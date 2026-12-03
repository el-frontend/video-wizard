import { useId } from 'react';
import Link from 'next/link';
import { projectViewUrl } from './project-navigation';
import type { Scene } from '@workspace/video-project';
import type { CommandHandler } from '../lib/editor-commands';

export function NarrationEditor({
  scene,
  onCommand,
  expanded = false,
  project,
}: {
  scene: Scene;
  onCommand: CommandHandler;
  expanded?: boolean;
  project?: string;
}) {
  const id = useId();
  return (
    <details className="edit-section" open={expanded || undefined}>
      <summary>Guion de la escena</summary>
      <div className="edit-field">
        <label htmlFor={id + '-headline'}>Titular</label>
        <textarea
          id={id + '-headline'}
          rows={2}
          value={scene.editorial?.headline ?? ''}
          onChange={(e) =>
            onCommand({ type: 'set-headline', sceneId: scene.id, text: e.target.value })
          }
        />
      </div>
      <div className="edit-field">
        <label htmlFor={id + '-text'}>Narración</label>
        <textarea
          id={id + '-text'}
          rows={4}
          value={scene.editorial?.narration ?? ''}
          onChange={(e) =>
            onCommand({ type: 'set-narration', sceneId: scene.id, text: e.target.value })
          }
        />
      </div>
      {scene.layers.some((l) => l.type === 'audio' && l.take?.stale) && (
        <p role="status" className="edit-note">
          Toma pendiente de actualizar.
        </p>
      )}
      {project && (
        <Link className="cb-quiet" href={projectViewUrl(project)}>
          Abrir conversación
        </Link>
      )}
    </details>
  );
}
