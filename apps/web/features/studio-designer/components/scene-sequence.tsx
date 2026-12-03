import { useRef } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Minus, Plus } from 'lucide-react';
import { programClock } from './program-transport';
import type { Scene } from '@workspace/video-project';

import { moveBeforeId, type CommandHandler } from '../lib/editor-commands';

export function SceneSequence({
  scenes,
  selectedId,
  onSelect,
  onCommand,
  heading,
}: {
  scenes: Scene[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCommand: CommandHandler;
  heading?: React.ReactNode;
}) {
  const addButton = useRef<HTMLButtonElement>(null);
  const index = scenes.findIndex((scene) => scene.id === selectedId);
  function move(direction: -1 | 1) {
    if (selectedId)
      onCommand({
        type: 'reorder-scene',
        sceneId: selectedId,
        beforeId: moveBeforeId(scenes, selectedId, direction),
      });
  }
  const starts: number[] = [];
  let elapsed = 0;
  for (const scene of scenes) {
    starts.push(elapsed);
    elapsed += scene.durationMs;
  }
  return (
    <section className="cb-scenes" aria-label="Secuencia de escenas">
      <div className="cb-between">
        <h2>Secuencia</h2>
        {heading}
      </div>
      {scenes.length ? (
        <ol className="cb-scene-strip">
          {scenes.map((scene, i) => {
            const start = starts[i]!;
            const still = [...scene.layers]
              .sort((a, b) => b.zIndex - a.zIndex)
              .find((l) => l.visible && (l.type === 'image' || l.type === 'video'));
            const label = scene.editorial?.headline || 'Escena ' + (i + 1);
            const text = scene.layers.find((l) => l.type === 'text' && l.visible);
            return (
              <li key={scene.id}>
                <button
                  type="button"
                  aria-pressed={scene.id === selectedId}
                  onClick={() => onSelect(scene.id)}
                >
                  <span className="cb-scene-image" aria-hidden="true">
                    {still?.type === 'image' ? (
                      <Image
                        alt=""
                        src={'/api/studio/assets/' + encodeURIComponent(still.assetId)}
                        fill
                        sizes="180px"
                        unoptimized
                      />
                    ) : still?.type === 'video' ? (
                      <video
                        muted
                        playsInline
                        preload="metadata"
                        src={
                          '/api/studio/assets/' +
                          encodeURIComponent(still.assetId) +
                          '#t=' +
                          still.sourceInMs / 1000
                        }
                      />
                    ) : (
                      <span>{text?.type === 'text' ? text.text : label}</span>
                    )}
                  </span>
                  <small>{programClock(start)}</small>
                  <strong>{label}</strong>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="cb-empty-sequence">Añade la primera escena para empezar el montaje.</p>
      )}
      <div className="edit-actions">
        <button
          type="button"
          className="edit-button"
          ref={addButton}
          onClick={() =>
            onCommand({
              type: 'add-scene',
              scene: { id: crypto.randomUUID(), durationMs: 5000, layers: [] },
            })
          }
        >
          <Plus size={15} aria-hidden="true" /> Añadir escena
        </button>
        {index >= 0 && (
          <>
            <button
              type="button"
              className="edit-button"
              disabled={index === 0}
              onClick={() => move(-1)}
            >
              <ArrowLeft size={15} aria-hidden="true" /> Adelantar
            </button>
            <button
              type="button"
              className="edit-button"
              disabled={index === scenes.length - 1}
              onClick={() => move(1)}
            >
              <ArrowRight size={15} aria-hidden="true" /> Retrasar
            </button>
            <button
              type="button"
              className="edit-button"
              onClick={() => {
                addButton.current?.focus();
                onCommand({ type: 'remove-scene', sceneId: scenes[index]!.id });
              }}
            >
              <Minus size={15} aria-hidden="true" /> Quitar escena
            </button>
          </>
        )}
      </div>
    </section>
  );
}
