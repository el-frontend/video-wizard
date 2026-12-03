'use client';

import { useId, useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import type { AssistantProvider } from '@workspace/video-project';
import { projectRequest } from '@/features/studio-projects/project-api';

export interface SessionConnection {
  origin: string;
  tunnel?: string;
}

export function ConnectSession({
  project,
  connection,
}: {
  project: string;
  connection: SessionConnection;
}) {
  const [provider, setProvider] = useState<AssistantProvider>('codex');
  const [claudeMode, setClaudeMode] = useState<'existing' | 'new'>('existing');
  const [code, setCode] = useState<{ token: string; expires: string }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const id = useId();
  const resumeClaude = provider === 'claude' && claudeMode === 'existing';
  const command = `node scripts/local-studio.mjs companion connect ${provider} --origin ${connection.origin}${resumeClaude ? ' --resume-session' : ''}`;

  async function generate() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const intent = await projectRequest<{ token: string; expires: string }>(
        '/api/studio/projects/' + project + '/pairing',
        { method: 'POST' }
      );
      setCode(intent);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No se pudo generar el código.');
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string, label: string) {
    setError('');
    setMessage('');
    try {
      await navigator.clipboard.writeText(value);
      setMessage(label);
    } catch {
      setError('Selecciona el texto y cópialo manualmente.');
    }
  }

  return (
    <section className="creative-connect" aria-labelledby={id + '-title'}>
      <div className="creative-connect-title">
        <Terminal size={20} aria-hidden="true" />
        <div>
          <h2 id={id + '-title'}>Conecta tu agente</h2>
          <p>
            Ejecuta el comando desde el repositorio de Video Wizard en el equipo donde tienes tu
            CLI.
          </p>
        </div>
      </div>
      <fieldset className="creative-provider">
        <legend>Agente</legend>
        {(['codex', 'claude'] as const).map((option) => (
          <label key={option}>
            <input
              type="radio"
              name={id}
              checked={provider === option}
              onChange={() => setProvider(option)}
            />
            {option === 'codex' ? 'Codex' : 'Claude Code'}
          </label>
        ))}
      </fieldset>
      {provider === 'claude' && (
        <fieldset className="creative-provider">
          <legend>Conversación de Claude Code</legend>
          <label>
            <input
              type="radio"
              name={id + '-mode'}
              checked={claudeMode === 'existing'}
              onChange={() => setClaudeMode('existing')}
            />
            Continuar una conversación existente
          </label>
          <label>
            <input
              type="radio"
              name={id + '-mode'}
              checked={claudeMode === 'new'}
              onChange={() => setClaudeMode('new')}
            />
            Abrir una conversación nueva
          </label>
        </fieldset>
      )}
      {connection.tunnel && (
        <details className="creative-tunnel">
          <summary>Estoy en otro equipo</summary>
          <p>Abre este túnel por Tailscale en una terminal aparte.</p>
          <div className="creative-command">
            <code>{connection.tunnel}</code>
            <button
              type="button"
              className="studio-secondary"
              onClick={() => void copy(connection.tunnel!, 'Túnel copiado.')}
            >
              Copiar túnel
            </button>
          </div>
        </details>
      )}
      <ol className="creative-steps">
        <li>
          <p>Ejecuta el comando de conexión.</p>
          <div className="creative-command">
            <code>{command}</code>
            <button
              type="button"
              className="studio-secondary"
              onClick={() => void copy(command, 'Comando copiado.')}
            >
              <Copy size={15} aria-hidden="true" /> Copiar comando
            </button>
          </div>
        </li>
        <li>
          <p>
            Pega el código cuando la terminal lo pida.
            {provider === 'codex' && ' Después pega el ID de tu sesión de Codex.'}
            {resumeClaude &&
              ' Después pega el ID de la conversación de Claude Code que quieres continuar.'}
            {provider === 'claude' &&
              !resumeClaude &&
              ' Claude Code abrirá una conversación para este proyecto.'}
          </p>
          {code && (
            <div className="creative-command">
              <label className="sr-only" htmlFor={id + '-code'}>
                Código de vinculación
              </label>
              <input
                id={id + '-code'}
                className="creative-code-input"
                readOnly
                value={code.token}
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                className="studio-secondary"
                onClick={() => void copy(code.token, 'Código copiado.')}
              >
                <Copy size={15} aria-hidden="true" /> Copiar código
              </button>
            </div>
          )}
          <button
            type="button"
            className={code ? 'edit-button' : 'studio-primary'}
            disabled={busy}
            onClick={() => void generate()}
          >
            {busy ? 'Generando…' : code ? 'Generar otro código' : 'Generar código'}
          </button>
          {code && (
            <small>
              Válido hasta las{' '}
              {new Date(code.expires).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
              . Úsalo una vez.
            </small>
          )}
        </li>
      </ol>
      {message && (
        <p role="status" className="creative-connection-status">
          <Check size={15} aria-hidden="true" />
          {message}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
