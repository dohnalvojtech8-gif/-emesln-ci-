import { useCallback, useEffect, useRef, useState } from 'react';
import { voiceTitle } from './messages';

const MAX_SECONDS = 5 * 60;
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const canRecord = () => typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

/** Nahrávání hlasové zprávy. Mikrofon se vypne hned po skončení nebo zrušení. */
export function useRecorder({ onDone, onError }: { onDone: (file: File) => void; onError: (message: string) => void }) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const keep = useRef(false);

  const finish = useCallback((send: boolean) => {
    keep.current = send;
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }, []);
  useEffect(() => () => finish(false), [finish]);

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      onError(err instanceof DOMException && err.name === 'NotAllowedError' ? 'Mikrofon není povolený. Povolíš ho v nastavení telefonu nebo prohlížeče.' : 'Mikrofon se nepodařilo zapnout.');
      return;
    }
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48_000 });
    const chunks: Blob[] = [];
    const from = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - from) / 1000);
      setSeconds(passed);
      if (passed >= MAX_SECONDS) finish(true);
    }, 250);
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      clearInterval(timer);
      for (const track of stream.getTracks()) track.stop();
      recorder.current = null;
      setSeconds(null);
      if (!keep.current) return;
      const mime = (r.mimeType || type || 'audio/webm').split(';')[0]!;
      const length = Math.max(1, Math.round((Date.now() - from) / 1000));
      onDone(new File(chunks, `${voiceTitle(length)}.${mime.split('/')[1]}`, { type: mime }));
    };
    recorder.current = r;
    r.start();
    setSeconds(0);
  };
  return { seconds, start, send: () => finish(true), cancel: () => finish(false) };
}
