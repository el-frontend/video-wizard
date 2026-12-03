'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ArrowUpRight, Plus, Scissors, Upload } from 'lucide-react';
import { CollectionHeading } from '@/features/studio-libraries/components/collection-heading';
import { useAssetPage } from '@/features/studio-libraries/hooks/use-library';
import { batchKey } from '../lib/batch-draft';
import { shortClock } from '../lib/short-clock';
import { RangeEditor, type RangeMarks } from './range-editor';
import { useShorts } from '../hooks/use-shorts';

export function ShortsWorkspace({
  ownerId,
  sourceId,
  analysisAvailable,
}: {
  ownerId?: string;
  sourceId?: string;
  analysisAvailable?: boolean;
}) {
  const studio = useShorts(ownerId, sourceId);
  const video = useRef<HTMLVideoElement>(null);
  const marks = useRef<RangeMarks>(null);
  const [url, setUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const assets = useAssetPage('video');
  const asset = studio.asset;
  const busy = !!studio.busy;
  const assetId = asset?.id;
  const sourceSelect = (
    <div className="cb-form">
      <label>
        Vídeo de origen
        <select
          aria-label="Vídeo de origen en la biblioteca"
          value={assetId ?? ''}
          disabled={busy}
          onChange={(e) => {
            const selected = assets.items.find((item) => item.id === e.target.value);
            if (selected) {
              void studio.load(selected);
              setImporting(false);
            }
          }}
        >
          <option value="" disabled>
            Seleccionar de la biblioteca
          </option>
          {asset && !assets.items.some((a) => a.id === asset.id) && (
            <option value={asset.id}>{asset.name}</option>
          )}
          {assets.items.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      {assets.cursor && (
        <button
          type="button"
          disabled={assets.busy || busy}
          className="cb-inline-link"
          onClick={assets.more}
        >
          Cargar más vídeos
        </button>
      )}
      {assets.error && <p role="alert">{assets.error}</p>}
    </div>
  );

  const uploader = (
    <div id="material" className="cb-form">
      <label className="studio-primary cb-file-button">
        <Upload size={16} /> Cargar vídeo
        <input
          aria-label="Cargar vídeo"
          type="file"
          disabled={busy}
          accept="video/mp4,video/webm,video/quicktime"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void studio.load(file);
            e.target.value = '';
          }}
        />
      </label>
      <form
        className="cb-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) void studio.load(url.trim());
        }}
      >
        <label>
          Enlace de YouTube
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
          />
        </label>
        <button className="studio-secondary" type="submit" disabled={busy}>
          Importar enlace
        </button>
      </form>
      <Link className="cb-inline-link" href="/assets?media=video">
        Elegir de Recursos
      </Link>
      {analysisAvailable && (
        <Link className="cb-inline-link" href="/video-wizard?review=shorts">
          Sugerir fragmentos con IA
        </Link>
      )}
    </div>
  );

  return (
    <section lang="es" className="studio-workspace cb-collection">
      <CollectionHeading
        title="Shorts"
        description="Marca los fragmentos que quieres convertir en proyectos verticales."
      >
        {asset && (
          <button
            type="button"
            aria-expanded={importing}
            className="studio-secondary"
            disabled={busy}
            onClick={() => setImporting(!importing)}
          >
            <Plus size={16} /> {importing ? 'Cerrar importación' : 'Importar material'}
          </button>
        )}
      </CollectionHeading>
      {studio.storageFailed && <p role="status">No se pudo guardar el lote en este navegador.</p>}
      {studio.error && <p role="alert">{studio.error}</p>}
      {busy && (
        <p role="status" className="cb-confirm">
          {studio.busy}
        </p>
      )}
      {!asset ? (
        <div className="cb-collection-split">
          <div className="cb-collection-stack">
            <div className="cb-short-cover">
              <Image
                fill
                src="/cabina/astronaut.webp"
                alt=""
                sizes="(max-width: 660px) 92vw, 62vw"
              />
              <i aria-hidden="true" />
              <div>
                <Scissors size={22} />
                <span>Vídeo de origen</span>
              </div>
            </div>
            {sourceSelect}
          </div>
          <aside className="cb-pane cb-collection-stack">
            <h2>Importar material</h2>
            <p className="cb-fine">
              Sube un vídeo, elige uno de tus recursos o importa un enlace para empezar a marcar
              fragmentos.
            </p>
            {uploader}
          </aside>
        </div>
      ) : (
        <>
          {importing && (
            <div className="cb-pane cb-import-source cb-collection-stack">
              <h2>Importar material</h2>
              {uploader}
              <button
                type="button"
                className="cb-inline-link"
                disabled={busy}
                onClick={() => {
                  studio.reset();
                  setImporting(false);
                }}
              >
                Iniciar otro lote
              </button>
            </div>
          )}
          <div className="cb-collection-split">
            <section className="cb-collection-stack">
              <div className="cb-source-player">
                <video
                  key={asset.id}
                  ref={video}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label="Vídeo de origen"
                  src={'/api/studio/assets/' + encodeURIComponent(asset.id)}
                />
              </div>
              {sourceSelect}
              <div className="cb-transcript">
                <header className="cb-section-heading">
                  <h2>Transcripción de referencia</h2>
                  <span className="cb-fine">{shortClock(asset.durationMs!)}</span>
                </header>
                {asset.hasAudio ? (
                  <>
                    {!studio.transcribed && (
                      <p className="cb-fine">
                        Transcribe el audio para elegir fragmentos por su texto.
                      </p>
                    )}
                    <button
                      type="button"
                      className="studio-secondary"
                      disabled={busy}
                      onClick={() => void studio.transcribe()}
                    >
                      {studio.transcribed ? 'Volver a transcribir' : 'Transcribir audio'}
                    </button>
                    {studio.transcribed &&
                      (studio.cues.length ? (
                        <ol className="cb-cue-list">
                          {studio.cues.map((cue) => (
                            <li key={cue.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  if (video.current) video.current.currentTime = cue.startMs / 1000;
                                  marks.current?.setRange(cue.startMs, cue.endMs);
                                }}
                              >
                                <span>
                                  <small>
                                    {shortClock(cue.startMs)} – {shortClock(cue.endMs)}
                                  </small>
                                  {cue.text}
                                </span>
                                <Plus size={15} aria-hidden="true" />
                              </button>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="cb-fine">La transcripción no encontró voz.</p>
                      ))}
                  </>
                ) : (
                  <p className="cb-fine">
                    Este vídeo carece de pista de audio. Puedes marcar los intervalos a mano.
                  </p>
                )}
              </div>
            </section>
            <RangeEditor
              ref={marks}
              sourceId={asset.id}
              captions={studio.cues}
              key={asset.id + (studio.suggestions ? ':suggested' : '')}
              storageKey={ownerId ? batchKey(ownerId) + ':' + asset.id : undefined}
              suggestions={studio.suggestions}
              duration={asset.durationMs!}
              position={() => Math.round((video.current?.currentTime ?? 0) * 1000)}
              busy={busy}
              create={studio.create}
            />
          </div>
          {!!studio.projects.length && (
            <section className="cb-collection-section" aria-label="Proyectos creados">
              <h2>Proyectos creados</h2>
              <ul className="cb-cue-list">
                {studio.projects.map((p) => (
                  <li key={p.document.id}>
                    <Link
                      href={
                        '/designer/' +
                        encodeURIComponent(p.document.id) +
                        '?shorts=' +
                        encodeURIComponent(asset.id)
                      }
                    >
                      <span>
                        <small>{shortClock(p.document.durationMs)}</small>
                        {p.document.title}
                      </span>
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </section>
  );
}
