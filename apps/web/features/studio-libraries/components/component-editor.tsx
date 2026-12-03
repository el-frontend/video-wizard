'use client';
import { useEffect, useState } from 'react';
import type { PreviewDraft } from '../catalog';
import type { EntryOf, EngineId } from '@workspace/video-project';
import { useLibrary, keyOf, pin } from '../hooks/use-library';
import { useIdentity, type Publish } from './edition-fields';

export function ComponentEditor({
  engine,
  entry,
  versions,
  publish,
  onPreview,
}: {
  entry?: EntryOf<'component'>;
  engine: EngineId;
  versions: number;
  publish: Publish;
  onPreview?: PreviewDraft;
}) {
  const library = useLibrary('component', engine),
    identity = useIdentity(entry, versions);
  const presets = library.entries.filter((e) => e.kind === 'component' && e.manifest.builtin);
  const [source, setSource] = useState(entry ? keyOf(entry) : '');
  useEffect(() => {
    onPreview?.({ name: identity.name });
  }, [identity.name, onPreview]);
  return (
    <form
      className="library-fields"
      onSubmit={(e) => {
        e.preventDefault();
        const base = presets.find((s) => keyOf(s) === source);
        if (base)
          void publish('/api/studio/library-editions', {
            ...identity.data(),
            kind: 'component',
            sourceRef: pin(base),
          });
      }}
    >
      {identity.fields}
      <label>
        Implementación de subtítulos
        <select required value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Selecciona un preset</option>
          {presets.map((row) => (
            <option key={keyOf(row)} value={keyOf(row)}>
              {row.name} · v{row.version}
            </option>
          ))}
        </select>
      </label>
      {library.error && <p role="alert">{library.error}</p>}
      {!library.loading && !library.error && !presets.length && (
        <p>Instala un componente de subtítulos compatible en el catálogo.</p>
      )}
      <button className="studio-primary" disabled={!presets.length}>
        Publicar componente
      </button>
    </form>
  );
}
