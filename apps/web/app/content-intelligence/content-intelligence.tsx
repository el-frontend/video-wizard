'use client';

import Link from 'next/link';
import { useState } from 'react';
import { VideoHeader } from '@/features/video/components/video-header';
import { AnalysisResults } from '@/features/video/components/analysis-results';
import { useContentAnalysis } from '@/lib/hooks/useContentAnalysis';

const SAMPLE_TRANSCRIPT = `[00:00 - 00:15] ¿A qué suena una fotografía? Al observar una copia de las primeras imágenes lunares, casi se puede oír la radio de los astronautas.
[00:15 - 00:45] En la sala de control, los técnicos preparaban el contacto con la nave. Había que decidir qué encuadre merecía un fotograma y cuándo pulsar el disparador.
[00:45 - 01:20] Hoy podemos ver el polvo en una bota y la sombra del módulo. Detrás de cada detalle hay una decisión de luz, tiempo y distancia. Volver a mirar esas fotografías también es escuchar aquellas decisiones.`;

export default function ContentIntelligence({ analysisAvailable }: { analysisAvailable: boolean }) {
  const [transcript, setTranscript] = useState('');
  const { analyzeContent, isAnalyzing, analysis, error, reset } = useContentAnalysis();
  const length = transcript.trim().length;
  return (
    <div className="cb-production">
      <VideoHeader
        title="Análisis de texto"
        description="Pega una transcripción para encontrar ganchos, pasajes y cierres."
      />
      <div className="production-equal">
        <form
          className="production-pane production-stack"
          onSubmit={(event) => {
            event.preventDefault();
            if (analysisAvailable && length >= 100 && !isAnalyzing)
              void analyzeContent(transcript, 'auto');
          }}
        >
          <label className="production-field">
            Transcripción
            <textarea
              required
              minLength={100}
              rows={10}
              value={transcript}
              disabled={isAnalyzing}
              placeholder="Pega el texto del vídeo. Puedes incluir marcas de tiempo como [00:00 - 00:15]."
              onChange={(event) => {
                setTranscript(event.target.value);
                reset();
              }}
            />
          </label>
          <div className="production-between">
            <span className="production-note">
              Mínimo 100 caracteres · {length.toLocaleString('es-ES')} escritos
            </span>
            <button
              type="button"
              className="production-link"
              disabled={isAnalyzing}
              onClick={() => {
                setTranscript(SAMPLE_TRANSCRIPT);
                reset();
              }}
            >
              Cargar texto de ejemplo
            </button>
          </div>
          {!analysisAvailable && (
            <div className="production-callout">
              El análisis automático requiere configurar OpenAI en este estudio. Puedes trabajar el
              guion en el{' '}
              <Link className="underline" href="/create">
                chat creativo
              </Link>
              .
            </div>
          )}
          <div className="production-actions">
            <button
              className="production-action"
              disabled={!analysisAvailable || length < 100 || isAnalyzing}
              type="submit"
            >
              {isAnalyzing ? 'Analizando…' : 'Analizar texto'}
            </button>
            {length > 0 && (
              <button
                className="production-secondary"
                type="button"
                disabled={isAnalyzing}
                onClick={() => {
                  setTranscript('');
                  reset();
                }}
              >
                Limpiar
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="production-alert">
              {error}
            </p>
          )}
        </form>
        <section className="production-stack" aria-live="polite" aria-busy={isAnalyzing}>
          <h2>Fragmentos del texto</h2>
          {analysis ? (
            <AnalysisResults analysis={analysis} />
          ) : (
            <div className="production-empty">
              <h3>{isAnalyzing ? 'Buscando fragmentos…' : 'Aún sin analizar'}</h3>
              <p>Los fragmentos incluirán su intervalo, su gancho y la puntuación del análisis.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
