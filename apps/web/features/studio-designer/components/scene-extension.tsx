import { useMemo, useState } from 'react';
import {
  applyCommand,
  sceneStartMs,
  type AssetDescriptor,
  type ProjectDraft,
  type Scene,
} from '@workspace/video-project';
import { checkLayerRange, type CommandHandler } from '../lib/editor-commands';
import { NumberField } from './number-field';

type FindAsset = (id: string) => AssetDescriptor | null | undefined;

function previewSceneDuration(
  document: ProjectDraft,
  scene: Scene,
  asset: FindAsset,
  durationMs: number
) {
  if (durationMs === scene.durationMs) return null;
  const command = { type: 'set-scene-duration' as const, sceneId: scene.id, durationMs };
  try {
    const preview = applyCommand(document, command);
    if (durationMs > scene.durationMs) {
      for (const layer of scene.layers) {
        if (layer.endAnchor !== 'scene-end' || !('sourceInMs' in layer)) continue;
        const error = checkLayerRange(
          layer,
          { endMs: Math.max(durationMs, layer.endMs) },
          asset(layer.assetId)?.durationMs
        );
        if (error) return { error };
      }
    }
    return { preview, command };
  } catch (cause) {
    return {
      error:
        cause instanceof RangeError
          ? cause.message
          : 'La duración excede el intervalo permitido del proyecto.',
    };
  }
}

export function SceneExtension({
  document,
  scene,
  asset,
  onCommand,
}: {
  document: ProjectDraft;
  scene: Scene;
  asset: FindAsset;
  onCommand: CommandHandler;
}) {
  const [proposal, setProposal] = useState<number | null>(null);
  const durationMs = proposal ?? scene.durationMs;
  const edit = useMemo(
    () => previewSceneDuration(document, scene, asset, durationMs),
    [document, scene, asset, durationMs]
  );
  const next = document.scenes[document.scenes.findIndex((s) => s.id === scene.id) + 1];
  return (
    <details className="edit-section">
      <summary>Duración de la escena</summary>
      <NumberField
        label="Duración propuesta (ms)"
        value={durationMs}
        min={1}
        onCommit={(ms) => {
          setProposal(ms);
        }}
      />
      {edit?.error && <p role="alert">{edit.error}</p>}
      {edit?.preview && (
        <div>
          <p className="edit-note" role="status">
            Escena de {scene.durationMs} a {durationMs} ms. Proyecto de {document.durationMs} a{' '}
            {edit.preview.durationMs} ms.
            {next &&
              ' La escena siguiente comenzará en ' + sceneStartMs(edit.preview, next.id) + ' ms.'}
            {durationMs > scene.durationMs &&
              ' Capas con fin anclado que se amplían: ' +
                scene.layers.filter((l) => l.endAnchor === 'scene-end' && l.endMs < durationMs)
                  .length +
                '.'}
          </p>
          <button
            className="edit-button"
            type="button"
            onClick={() => {
              onCommand(edit.command);
              setProposal(null);
            }}
          >
            {durationMs < scene.durationMs ? 'Aplicar duración' : 'Aplicar ampliación'}
          </button>
        </div>
      )}
    </details>
  );
}
