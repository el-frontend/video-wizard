'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Mic, Square, Upload, X } from 'lucide-react';
import { Waveform } from '@/features/studio-designer/components/program-transport';
import { projectRequest } from '@/features/studio-projects/project-api';

function subscribeDevices(listener: () => void) {
  navigator.mediaDevices?.addEventListener('devicechange', listener);
  return () => navigator.mediaDevices?.removeEventListener('devicechange', listener);
}

export function VoiceNote({
  onClose,
  onText,
}: {
  onClose: () => void;
  onText: (value: string) => void;
}) {
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'recording' | 'transcribing'>('idle');
  const [audio, setAudio] = useState<Blob>();
  const objectUrl = useRef('');
  const [url, setUrl] = useState('');
  function keepRecording(blob: Blob) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(blob);
    setUrl(objectUrl.current);
    setAudio(blob);
  }
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState('');
  const [seconds, setSeconds] = useState(0);
  const recording = useRef<MediaRecorder | null>(null);
  const live = useRef(false);
  const request = useRef<AbortController | null>(null);
  const canRecord = useSyncExternalStore(
    subscribeDevices,
    () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined',
    () => false
  );

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      request.current?.abort();
      if (recording.current?.state === 'recording') recording.current.stop();
      recording.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);
  useEffect(() => {
    if (phase !== 'recording') return;
    const start = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      setSeconds(elapsed);
      if (elapsed >= 30 && recording.current?.state === 'recording') recording.current.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  async function record() {
    setError('');
    setPhase('requesting');
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(
        (type) => MediaRecorder.isTypeSupported(type)
      );
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
        if (live.current) {
          keepRecording(new Blob(chunks, { type: recorder.mimeType }));
          setTranscript('');
          setPhase('idle');
        }
      };
      recorder.onerror = () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
        if (live.current) {
          setPhase('idle');
          setError('Se interrumpió la grabación. Puedes usar un archivo de audio.');
        }
      };
      recording.current = recorder;
      recorder.start(1000);
      setSeconds(0);
      setPhase('recording');
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (live.current) {
        setPhase('idle');
        setError(
          'No se pudo abrir el micrófono. Revisa el permiso o selecciona un archivo de audio.'
        );
      }
    }
  }

  async function transcribe() {
    if (!audio || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPhase('transcribing');
    setError('');
    try {
      const result = await projectRequest<{ text: string }>('/api/studio/voice-notes', {
        method: 'POST',
        headers: { 'Content-Type': audio.type },
        body: audio,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setTranscript(result.text);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'No se pudo transcribir la nota.');
    } finally {
      if (!controller.signal.aborted) setPhase('idle');
      request.current = null;
    }
  }

  return (
    <section className="cb-voice-note cb-paper-panel" aria-label="Nota de voz">
      <div className="cb-between">
        <h2>
          {phase === 'recording' ? 'Grabando' : audio ? 'Escucha tu nota' : 'Micrófono de cabina'}
        </h2>
        <button
          type="button"
          className="cb-icon-key"
          onClick={onClose}
          aria-label="Cerrar nota de voz"
        >
          <X size={19} />
        </button>
      </div>
      <p>
        Graba hasta 30 segundos o elige un audio. Puedes revisar la transcripción de Whisper local
        antes de enviarla.
      </p>
      <div className="cb-voice-wave">
        <Waveform fraction={phase === 'recording' ? seconds / 30 : 0} />
      </div>
      <div className="cb-editor-actions">
        {phase === 'recording' ? (
          <button
            type="button"
            className="studio-primary"
            onClick={() => recording.current?.stop()}
          >
            <Square size={15} /> Detener · {Math.floor(seconds / 60)}:
            {String(seconds % 60).padStart(2, '0')}
          </button>
        ) : canRecord ? (
          <button
            type="button"
            className="studio-secondary"
            disabled={phase !== 'idle'}
            onClick={() => void record()}
          >
            <Mic size={15} />
            {phase === 'requesting'
              ? 'Esperando permiso…'
              : audio
                ? 'Volver a grabar'
                : 'Grabar nota'}
          </button>
        ) : (
          <span className="cb-muted">El micrófono no está disponible en este navegador.</span>
        )}
        <label className="studio-secondary cb-file-button">
          <Upload size={15} />
          Elegir audio
          <input
            aria-label="Elegir archivo de audio"
            type="file"
            accept="audio/*"
            disabled={phase !== 'idle'}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              if (file.size > 16 * 1024 * 1024) {
                setError('Elige un audio de hasta 16 MB.');
                return;
              }
              keepRecording(file);
              setTranscript('');
              setError('');
            }}
          />
        </label>
      </div>
      {url && <audio src={url} controls aria-label="Escuchar nota de voz" />}
      {audio && (
        <button
          type="button"
          className="studio-secondary"
          disabled={phase !== 'idle'}
          onClick={() => void transcribe()}
        >
          {phase === 'transcribing' ? 'Transcribiendo…' : 'Transcribir nota'}
        </button>
      )}
      {transcript && (
        <>
          <label className="cb-form-label">
            Transcripción
            <textarea rows={4} value={transcript} onChange={(e) => setTranscript(e.target.value)} />
          </label>
          <button
            type="button"
            className="studio-primary"
            disabled={phase !== 'idle' || !transcript.trim()}
            onClick={() => onText(transcript.trim())}
          >
            Usar en el mensaje
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="studio-warning">
          {error}
        </p>
      )}
    </section>
  );
}
