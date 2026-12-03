'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, useRef } from 'react';
import { ArrowLeft, ArrowUpRight, Plus } from 'lucide-react';
import {
  type EngineId,
  type LibraryKind,
  type LibraryEntry,
  supportsStudioEngine,
} from '@workspace/video-project';
import { engineName, canvasLabel } from '@/features/studio-projects/project-labels';
import { keyOf, post, useLibrary } from '../hooks/use-library';
import { catalogs, latestEditions, editionHref, type SpecimenDraft } from '../catalog';
import { CollectionHeading } from './collection-heading';
import { CatalogSpecimen } from './catalog-specimen';
import { TemplatePreview } from './template-preview';
import { ComponentEditor } from './component-editor';
import { BrandEditor } from './brand-editor';
import { StyleEditor } from './style-editor';
import { TemplateEditor, InstantiateForm } from './template-editor';
import { UseInProject } from './use-in-project';
import { LibraryPreview } from './library-preview';
import type { Publish } from './edition-fields';
export { AssetBrowser } from './asset-browser';

function editionLabel(entry: LibraryEntry) {
  if (entry.kind === 'brand') return 'Identidad visual';
  if (entry.kind === 'style') return 'Apariencia';
  if (entry.kind === 'template' && entry.structure) return canvasLabel(entry.structure.canvas);
  return engineName[entry.engine];
}

export function LibraryBrowser({
  kind,
  initialId,
  initialVersion,
  ownerId,
  stored = false,
}: {
  kind: LibraryKind;
  initialId?: string;
  initialVersion?: number;
  stored?: boolean;
  ownerId: string;
}) {
  const [generation, setGeneration] = useState(0);
  const [engine, setEngine] = useState<EngineId | ''>('');
  const [version, setVersion] = useState(initialVersion);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const flight = useRef(false);
  const router = useRouter();
  const catalog = catalogs[kind];
  const creating = initialId === 'new' && !stored;
  const index = !initialId;
  const library = useLibrary(kind, index && engine ? engine : undefined, { generation });
  const first = latestEditions(library.entries);
  const versions = creating ? [] : library.entries.filter((e) => e.id === initialId);
  const selected = versions.find((e) => e.version === version) ?? versions[0];
  const next = versions.reduce((n, e) => Math.max(n, e.version), 0) + 1;
  const verified = useLibrary(
    'template',
    selected?.kind === 'template' ? selected.engine : undefined,
    {
      enabled: selected?.kind === 'template',
      generation,
    }
  );
  const canInstantiate =
    selected?.kind === 'template' &&
    supportsStudioEngine(selected, selected.engine) &&
    verified.entries.some((e) => keyOf(e) === keyOf(selected));
  const activeEngine = selected && 'engine' in selected ? selected.engine : engine || 'remotion';

  const sampleKey = `${kind}/${encodeURIComponent(initialId ?? '')}/${selected?.version ?? 0}/${activeEngine}/${editing}`;
  const [sample, setSample] = useState<{ key: string; draft: SpecimenDraft }>();
  const onPreview = useCallback(
    (draft: SpecimenDraft) => setSample({ key: sampleKey, draft }),
    [sampleKey]
  );
  const currentSample = sample?.key === sampleKey ? sample.draft : undefined;
  const templateDraft = currentSample?.templateDraft;

  async function provision() {
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await post('/api/studio/catalog', {});
      setGeneration((n) => n + 1);
      setNotice('Catálogo inicial instalado.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo instalar el catálogo.');
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }
  const publish: Publish = async (url, data) => {
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const saved = await post<LibraryEntry>(url, data);
      setVersion(saved.version);
      setEditing(false);
      setNotice(saved.name + ' · v' + saved.version + ' publicada.');
      setGeneration((n) => n + 1);
      const href = editionHref(kind, saved.id, saved.version);
      if (saved.id !== initialId) router.replace(href);
      else window.history.replaceState(null, '', href);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo publicar la edición.');
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };
  const install = (
    <button type="button" className="studio-secondary" disabled={busy} onClick={provision}>
      Instalar catálogo inicial
    </button>
  );
  const selectEngine = (
    <label className="cb-engine-filter">
      Motor
      <select value={engine} onChange={(e) => setEngine(e.target.value as typeof engine)}>
        {index && <option value="">Todos</option>}
        {!index && <option value="">Remotion</option>}
        {index && <option value="remotion">Remotion</option>}
        <option value="hyperframes">HyperFrames</option>
      </select>
    </label>
  );
  const feedback = (
    <>
      {busy && <p role="status">Guardando…</p>}
      {notice && (
        <p role="status" className="cb-confirm">
          {notice}
        </p>
      )}
      {(error || library.error) && (
        <p role="alert">
          {error || library.error}{' '}
          {library.error && (
            <button
              type="button"
              className="cb-inline-link"
              onClick={() => setGeneration((n) => n + 1)}
            >
              Reintentar
            </button>
          )}
        </p>
      )}
    </>
  );

  if (index)
    return (
      <section className="studio-workspace cb-collection" lang="es">
        <CollectionHeading title={catalog.name} description={catalog.description}>
          {kind !== 'brand' && selectEngine}
          <Link href={catalog.href + '/new'} className="studio-primary">
            <Plus size={16} /> {catalog.create}
          </Link>
        </CollectionHeading>
        {library.loading ? (
          <p role="status" className="cb-fine">
            Cargando biblioteca…
          </p>
        ) : first.length ? (
          <ul className="cb-catalog-grid">
            {first.map((row) => (
              <li key={row.id}>
                <Link
                  className="cb-catalog-card"
                  href={editionHref(kind, row.id, engine ? row.version : undefined)}
                >
                  <CatalogSpecimen kind={kind} entry={row} />
                  <span className="cb-card-title">
                    <strong>{row.name}</strong>
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </span>
                  <small>
                    Versión {row.version} · {editionLabel(row)}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          !library.error && (
            <section className="cb-collection-empty">
              <h2>{engine ? 'Sin versiones para este motor' : 'Tu colección está vacía'}</h2>
              <p>
                {engine
                  ? 'Prueba con otro motor o revisa las ediciones disponibles.'
                  : 'Crea una entrada o instala las colecciones iniciales del estudio.'}
              </p>
              {!engine && install}
            </section>
          )
        )}
        {(first.length > 0 || engine) && (
          <details className="cb-catalog-install">
            <summary>Catálogo inicial</summary>
            {install}
          </details>
        )}
        {feedback}
      </section>
    );

  return (
    <section className="studio-workspace cb-collection" lang="es">
      <CollectionHeading
        title={creating ? catalog.create : (selected?.name ?? catalog.name)}
        description={catalog.name + (selected ? ' / Versión ' + selected.version : '')}
      >
        <Link href={catalog.href} className="studio-secondary">
          <ArrowLeft size={16} /> Volver a {catalog.name.toLowerCase()}
        </Link>
      </CollectionHeading>
      {feedback}
      {!creating && !selected ? (
        library.loading ? (
          <p role="status">Cargando entrada…</p>
        ) : (
          !library.error && (
            <div className="cb-collection-empty">
              <p>No se encontró esta entrada en tu biblioteca.</p>
              {!first.length && install}
            </div>
          )
        )
      ) : (
        <div className="cb-collection-split">
          <div className="cb-collection-stack">
            {kind === 'template' ? (
              creating || editing ? (
                templateDraft ? (
                  <TemplatePreview key={sampleKey} draft={templateDraft} />
                ) : (
                  <p role="status">Preparando las escenas…</p>
                )
              ) : (
                selected?.kind === 'template' && (
                  <TemplatePreview
                    key={sampleKey}
                    entry={selected}
                    options={currentSample?.templateOptions}
                  />
                )
              )
            ) : (
              <div className="cb-spec-panel">
                <CatalogSpecimen kind={kind} entry={selected} draft={currentSample} />
              </div>
            )}
            {selected && (
              <>
                <label className="cb-version">
                  Versión de biblioteca
                  <select
                    value={selected.version}
                    disabled={busy}
                    onChange={(e) => {
                      const chosen = Number(e.target.value);
                      setVersion(chosen);
                      window.history.replaceState(null, '', editionHref(kind, selected.id, chosen));
                      setError('');
                      setNotice('');
                      setEditing(false);
                    }}
                  >
                    {versions.map((row) => (
                      <option value={row.version} key={row.version}>
                        Versión {row.version}
                        {'engine' in row ? ' · ' + engineName[row.engine] : ''}
                      </option>
                    ))}
                  </select>
                </label>
                {selected.kind === 'component' && (
                  <LibraryPreview key={keyOf(selected)} entry={selected} />
                )}
                {selected.kind !== 'template' && (
                  <div className="cb-pane cb-collection-stack" key={keyOf(selected)}>
                    <h2>Usar en un proyecto</h2>
                    <UseInProject material={selected} ownerId={ownerId} />
                  </div>
                )}
              </>
            )}
          </div>
          <section className="cb-pane cb-collection-stack" aria-label="Edición de biblioteca">
            <h2>
              {creating
                ? 'Definición'
                : kind === 'template' && !editing
                  ? 'Crear un proyecto'
                  : 'Editar versión'}
            </h2>
            {creating && (kind === 'template' || kind === 'component') && selectEngine}
            {selected?.kind === 'template' && (
              <div className="cb-switch-bank" role="group" aria-label="Modo de la plantilla">
                <button type="button" aria-pressed={!editing} onClick={() => setEditing(false)}>
                  Usar plantilla
                </button>
                <button type="button" aria-pressed={editing} onClick={() => setEditing(true)}>
                  Editar plantilla
                </button>
              </div>
            )}
            <fieldset
              className="cb-edition-fields"
              disabled={busy}
              key={(selected ? keyOf(selected) : 'new') + activeEngine}
            >
              {kind === 'template' &&
                (selected?.kind === 'template' && !editing ? (
                  verified.loading ? (
                    <p role="status">Comprobando la plantilla…</p>
                  ) : canInstantiate ? (
                    <InstantiateForm entry={selected} onPreview={onPreview} />
                  ) : (
                    <p role={verified.error ? 'alert' : undefined}>
                      {verified.error ||
                        'Esta versión carece de una implementación editable disponible.'}
                    </p>
                  )
                ) : (
                  <TemplateEditor
                    engine={activeEngine}
                    entry={selected?.kind === 'template' ? selected : undefined}
                    nextVersion={next}
                    publish={publish}
                    onPreview={onPreview}
                  />
                ))}
              {kind === 'component' && (
                <ComponentEditor
                  engine={activeEngine}
                  entry={selected?.kind === 'component' ? selected : undefined}
                  versions={next}
                  publish={publish}
                  onPreview={onPreview}
                />
              )}
              {kind === 'brand' && (
                <BrandEditor
                  entry={selected?.kind === 'brand' ? selected : undefined}
                  nextVersion={next}
                  publish={publish}
                  onPreview={onPreview}
                />
              )}
              {kind === 'style' && (
                <StyleEditor
                  entry={selected?.kind === 'style' ? selected : undefined}
                  nextVersion={next}
                  publish={publish}
                  onPreview={onPreview}
                />
              )}
            </fieldset>
          </section>
        </div>
      )}
    </section>
  );
}
