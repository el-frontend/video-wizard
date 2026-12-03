'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownToLine,
  ArrowUpRight,
  AudioLines,
  KeyRound,
  SlidersHorizontal,
} from 'lucide-react';
import { useSpeechTakes } from './use-speech-takes';
import { timeLabel } from '@/features/studio-projects/project-labels';
import { MAX_SPEECH_CHARACTERS, voiceTones, type VoiceClip, type VoiceTone } from './voice-types';
import { useVoiceCatalog } from './use-voice-catalog';
import { VoiceCassette } from './voice-cassette';
import './voice.css';

function TakePlayer({ clip }: { clip: VoiceClip | undefined }) {
  const [playing, setPlaying] = useState(false);
  const src = clip && '/api/studio/assets/' + encodeURIComponent(clip.id);
  return (
    <section className="voice-deck" aria-label="Reproductor de tomas">
      <h2>Monitor de voz</h2>
      <VoiceCassette playing={playing} />
      {clip && src ? (
        <>
          <h3>{clip.name}</h3>
          <audio
            key={clip.id}
            controls
            preload="metadata"
            src={src}
            aria-label={'Escuchar ' + clip.name}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
          />
          <div className="voice-actions">
            <a className="cb-secondary" href={src} download={clip.name}>
              <ArrowDownToLine size={15} aria-hidden="true" /> Descargar MP3
            </a>
            <Link className="cb-quiet" href={'/assets/' + clip.id}>
              Usar en un proyecto <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </>
      ) : (
        <p className="voice-hint">Aquí podrás escuchar la toma y abrirla en Recursos.</p>
      )}
    </section>
  );
}

export function VoiceGenerator({
  connected,
  initialClips,
}: {
  connected: boolean;
  initialClips: VoiceClip[];
}) {
  const catalog = useVoiceCatalog(connected);
  const [voiceId, setVoiceId] = useState('');
  const voice = catalog.voices.find((item) => item.id === voiceId) ?? catalog.voices[0];
  const [tone, setTone] = useState<VoiceTone>('natural');
  const [speed, setSpeed] = useState(1);
  const [text, setText] = useState('');
  const { clips, clip, select, busy, error, notice, pending, generate, newTake } =
    useSpeechTakes(initialClips);

  return (
    <section className="cb-wrap cb-voice-page">
      <header className="voice-header">
        <div>
          <h1 className="cb-heading">Cabina de voz</h1>
          <p className="cb-intro">
            Convierte un fragmento de tu guion en una locución para el montaje.
          </p>
        </div>
        {connected && (
          <Link className="cb-secondary" href="/settings">
            <SlidersHorizontal size={16} aria-hidden="true" /> Ajustes de voz
          </Link>
        )}
      </header>
      <div className="voice-workbench">
        {connected ? (
          <form
            className="voice-script"
            onSubmit={(event) => {
              event.preventDefault();
              void generate(
                voice && text.trim()
                  ? { text: text.trim(), voiceId: voice.id, tone, speed }
                  : undefined
              );
            }}
            aria-label="Generar una locución"
          >
            <fieldset disabled={busy || pending}>
              <label className="voice-field" htmlFor="speech-text">
                Texto de la locución
              </label>
              <textarea
                id="speech-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
                maxLength={MAX_SPEECH_CHARACTERS}
                rows={5}
                placeholder="Escribe lo que quieres que diga la voz…"
                aria-describedby="speech-count"
              />
              <small id="speech-count" className="voice-count">
                {text.length} / {MAX_SPEECH_CHARACTERS} caracteres
              </small>
              <div className="voice-field">
                <label htmlFor="speech-voice">Voz de ElevenLabs</label>
                <select
                  id="speech-voice"
                  disabled={!catalog.voices.length}
                  value={voice?.id ?? ''}
                  onChange={(e) => setVoiceId(e.target.value)}
                >
                  {!catalog.voices.length && (
                    <option value="">
                      {catalog.loading ? 'Cargando voces…' : 'Sin voces disponibles'}
                    </option>
                  )}
                  {catalog.voices.map((v) => (
                    <option value={v.id} key={v.id}>
                      {v.name}
                      {v.accent ? ' · ' + v.accent : ''}
                    </option>
                  ))}
                </select>
              </div>
              {voice?.description && <p className="voice-hint">{voice.description}</p>}
              {voice?.previewUrl && (
                <details className="voice-sample" key={voice.id}>
                  <summary>Escuchar muestra de {voice.name}</summary>
                  <audio
                    controls
                    preload="none"
                    src={voice.previewUrl}
                    aria-label={'Muestra de ' + voice.name}
                  />
                </details>
              )}
              {catalog.error && (
                <p role="alert" className="voice-error">
                  {catalog.error}
                </p>
              )}
              {(catalog.nextCursor || catalog.error || (!catalog.loading && !voice)) && (
                <button
                  className="cb-quiet"
                  type="button"
                  disabled={catalog.loading}
                  onClick={() => void catalog.load(catalog.nextCursor)}
                >
                  {catalog.loading
                    ? 'Cargando…'
                    : catalog.error || !voice
                      ? 'Actualizar voces'
                      : 'Cargar más voces'}
                </button>
              )}
              <fieldset className="voice-tone">
                <legend>Tono</legend>
                <div className="cb-switch-bank" role="group" aria-label="Tono de la locución">
                  {(Object.keys(voiceTones) as VoiceTone[]).map((key) => (
                    <button
                      type="button"
                      key={key}
                      aria-pressed={key === tone}
                      onClick={() => setTone(key)}
                    >
                      {voiceTones[key].label}
                    </button>
                  ))}
                </div>
                <p className="voice-hint">{voiceTones[tone].description}</p>
              </fieldset>
              <div className="voice-speed">
                <label htmlFor="speech-speed">Velocidad</label>
                <output htmlFor="speech-speed">
                  {speed.toLocaleString('es', { minimumFractionDigits: 2 })}×
                </output>
                <input
                  id="speech-speed"
                  type="range"
                  min="0.7"
                  max="1.2"
                  step="0.05"
                  value={speed}
                  aria-valuetext={speed.toLocaleString('es') + ' veces la velocidad normal'}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                />
              </div>
            </fieldset>
            <div className="voice-generate">
              <p className="voice-hint">
                Generar una toma consume créditos de tu cuenta de ElevenLabs.
              </p>
              <div className="voice-actions">
                <button
                  className="cb-primary"
                  type="submit"
                  disabled={busy || (!pending && (!voice || !text.trim()))}
                >
                  <AudioLines size={17} aria-hidden="true" />
                  {busy ? 'Procesando…' : pending ? 'Consultar toma' : 'Generar audio'}
                </button>
                {pending && !busy && (
                  <button className="cb-quiet" type="button" onClick={newTake}>
                    Preparar otra toma
                  </button>
                )}
              </div>
            </div>
            {error && (
              <p className="voice-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="voice-hint" role="status">
                {notice}
              </p>
            )}
          </form>
        ) : (
          <section className="voice-connection-panel">
            <h2>Conecta ElevenLabs</h2>
            <p>
              Añade tu clave en Ajustes para elegir una voz, probar su tono y grabar la primera
              toma.
            </p>
            <Link className="cb-primary" href="/settings">
              <KeyRound size={16} aria-hidden="true" /> Conectar en Ajustes
            </Link>
          </section>
        )}
        <div className="voice-takes">
          <TakePlayer key={clip?.id ?? 'empty'} clip={clip} />
          {clips.length > 0 && (
            <section className="voice-history">
              <h2>Tomas recientes</h2>
              <ul>
                {clips.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={item.id === clip?.id}
                      onClick={() => select(item.id)}
                    >
                      <AudioLines size={16} aria-hidden="true" />
                      <span>{item.name}</span>
                      <small>{item.durationMs === null ? 'MP3' : timeLabel(item.durationMs)}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <Link className="cb-quiet" href="/assets?media=audio">
                Ver todos los audios <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
