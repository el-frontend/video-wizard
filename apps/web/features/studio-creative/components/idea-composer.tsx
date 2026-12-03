'use client';

import { useState } from 'react';
import { ArrowUp, Mic } from 'lucide-react';
import { VoiceNote } from './voice-note';

interface Props {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void | Promise<void>;
  submit?: string;
  busy?: boolean;
  showVoice?: boolean;
}

export function IdeaComposer({
  label,
  placeholder,
  value,
  onChange,
  onSend,
  submit = 'Enviar',
  busy,
  showVoice = false,
}: Props) {
  const [voice, setVoice] = useState(showVoice);
  const [error, setError] = useState('');
  return (
    <div className="cb-composition">
      <form
        className="cb-message-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && value.trim()) void onSend();
        }}
      >
        <textarea
          aria-label={label}
          placeholder={placeholder}
          maxLength={6000}
          rows={2}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          readOnly={busy}
        />
        <div className="cb-compose-foot">
          <button
            type="button"
            className="cb-mic"
            aria-expanded={voice}
            disabled={busy}
            onClick={() => setVoice(!voice)}
          >
            <Mic size={16} />
            Nota de voz
          </button>
          <button className="cb-send" type="submit" disabled={busy || !value.trim()}>
            {busy ? 'Enviando…' : submit}
            <ArrowUp size={15} />
          </button>
        </div>
      </form>
      {voice && (
        <VoiceNote
          onClose={() => {
            setVoice(false);
            setError('');
          }}
          onText={(text) => {
            const next = [value.trimEnd(), text].filter(Boolean).join(' ');
            if (next.length > 6000) {
              setError('Acorta la transcripción o el mensaje a 6000 caracteres.');
              return;
            }
            onChange(next);
            setVoice(false);
            setError('');
          }}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
