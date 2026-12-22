import { Pause, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import type { FileItem } from '../api/files';
import { clock, voiceLength } from './messages';

/** Přehrávač hlasové zprávy. */
export function VoicePlayer({ file }: { file: FileItem }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(voiceLength(file.title));
  return (
    <span className="nd-voice">
      <button type="button" aria-label={playing ? 'Pozastavit' : 'Přehrát hlasovou zprávu'} onClick={() => (playing ? audio.current?.pause() : void audio.current?.play().catch(() => setPlaying(false)))}>
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
      <progress max={length || 1} value={Math.min(at, length || 1)} aria-label="Průběh přehrávání" />
      <span className="nd-voice__time">{clock(playing || at ? at : (length ?? 0))}</span>
      <audio
        ref={audio}
        src={file.url ?? undefined}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => length === null && Number.isFinite(e.currentTarget.duration) && setLength(e.currentTarget.duration)}
        onEnded={() => setAt(0)}
      />
    </span>
  );
}
