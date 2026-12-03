import './voice-cassette.css';

export function VoiceCassette({ playing = false }: { playing?: boolean }) {
  return (
    <div className="voice-cassette" aria-hidden="true" data-playing={playing}>
      <div className="voice-tape-window">
        <i />
        <span />
        <i />
      </div>
    </div>
  );
}
