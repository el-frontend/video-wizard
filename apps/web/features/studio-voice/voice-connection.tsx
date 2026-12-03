'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowUpRight, Cable, Check, KeyRound } from 'lucide-react';
import { projectRequest } from '@/features/studio-projects/project-api';
import type { VoiceConnection as Connection } from './voice-types';
import './voice.css';

export function VoiceConnection({ initialConnected }: { initialConnected: boolean }) {
  const router = useRouter();
  const [connected, setConnected] = useState(initialConnected);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const flight = useRef(false);

  async function change(method: 'PUT' | 'DELETE', event?: FormEvent) {
    event?.preventDefault();
    if (flight.current) return;
    const key = input.current?.value.trim();
    if (method === 'PUT' && !key) return;
    flight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const state = await projectRequest<Connection>('/api/studio/voice/connection', {
        method,
        ...(method === 'PUT' && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apiKey: key }),
        }),
      });
      if (input.current) input.current.value = '';
      setConnected(state.connected);
      setEditing(false);
      setNotice(state.connected ? 'Clave verificada y guardada.' : 'Conexión eliminada.');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo actualizar la conexión.');
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="cb-wrap cb-voice-page">
      <h1 className="cb-heading">Ajustes de cuenta</h1>
      <p className="cb-intro">Gestiona los servicios que usas para producir en Cabina.</p>
      <section className="voice-connection-panel" aria-labelledby="elevenlabs-heading">
        <div className="voice-panel-head">
          <h2 id="elevenlabs-heading">
            <Cable size={21} aria-hidden="true" /> ElevenLabs
          </h2>
          <span className="voice-connection-status" data-connected={connected}>
            {connected ? <Check size={14} aria-hidden="true" /> : null}
            {connected ? 'Conectado' : 'Sin conectar'}
          </span>
        </div>
        <p>Usa las voces y los créditos de tu cuenta de ElevenLabs para crear locuciones.</p>
        {!connected || editing ? (
          <form className="voice-key-form" onSubmit={(e) => void change('PUT', e)}>
            <label className="voice-field" htmlFor="elevenlabs-key">
              Clave de API de ElevenLabs
            </label>
            <input
              id="elevenlabs-key"
              ref={input}
              type="password"
              autoComplete="off"
              spellCheck={false}
              maxLength={512}
              required
              readOnly={busy}
              aria-describedby="key-permissions"
            />
            <p id="key-permissions" className="voice-hint">
              Activa los permisos de lectura de voces y de texto a voz. Tu clave se guarda cifrada.
            </p>
            <a
              className="cb-quiet"
              href="https://elevenlabs.io/app/developers/api-keys"
              target="_blank"
              rel="noreferrer"
            >
              Crear una clave en ElevenLabs <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <div className="voice-actions">
              <button className="cb-primary" type="submit" disabled={busy}>
                <KeyRound size={16} aria-hidden="true" />
                {busy ? 'Verificando…' : 'Verificar y guardar'}
              </button>
              {editing && (
                <button
                  type="button"
                  className="cb-secondary"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false);
                    setError('');
                  }}
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        ) : (
          <div className="voice-actions">
            <Link className="cb-primary" href="/herramientas/voz">
              Abrir cabina de voz <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
            <button
              className="cb-secondary"
              disabled={busy}
              onClick={() => {
                setEditing(true);
                setNotice('');
                setError('');
              }}
            >
              Cambiar clave
            </button>
            <button className="cb-quiet" disabled={busy} onClick={() => void change('DELETE')}>
              Desconectar
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="voice-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="voice-hint">
            {notice}
          </p>
        )}
      </section>
    </section>
  );
}
