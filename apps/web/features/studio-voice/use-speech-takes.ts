'use client';

import { useRef, useState } from 'react';
import { projectRequest } from '@/features/studio-projects/project-api';
import type { SpeechDraft, SpeechResult, VoiceClip } from './voice-types';

export function useSpeechTakes(initialClips: VoiceClip[]) {
  const [clips, setClips] = useState(initialClips);
  const [selected, select] = useState(initialClips[0]?.id);
  const clip = clips.find((item) => item.id === selected) ?? clips[0];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState<SpeechDraft | null>(null);
  const flight = useRef(false);

  function newTake() {
    setPending(null);
    setNotice('');
    setError('');
  }

  async function generate(input: Omit<SpeechDraft, 'requestId'> | undefined) {
    if (flight.current || (!pending && !input)) return;
    const draft = pending ?? { ...input!, requestId: crypto.randomUUID() };
    flight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    setPending(draft);
    try {
      const result = await projectRequest<SpeechResult>('/api/studio/voice/clips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (result.state === 'pending') {
        setNotice('La toma sigue en curso. Puedes consultar su estado.');
        return;
      }
      setPending(null);
      if (result.state === 'failed') {
        setError(result.message);
        return;
      }
      setClips((old) =>
        [result.asset, ...old.filter((item) => item.id !== result.asset.id)].slice(0, 8)
      );
      select(result.asset.id);
      setNotice('Toma guardada en Recursos.');
    } catch (cause) {
      // The server might have accepted this paid request before the response was lost.
      setError(cause instanceof Error ? cause.message : 'No se pudo confirmar la toma.');
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }

  return { clips, clip, select, busy, error, notice, pending: Boolean(pending), generate, newTake };
}
