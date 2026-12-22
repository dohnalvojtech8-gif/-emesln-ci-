interface SpeechResult {
  readonly isFinal: boolean;
  readonly [index: number]: { transcript: string } | undefined;
}
interface Recognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
  stop(): void;
}
type RecognitionClass = new () => Recognition;

const find = (): RecognitionClass | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canListen = () => find() !== undefined;

const ERRORS: Record<string, string> = {
  'not-allowed': 'Mikrofon není povolený. Povolíš ho v nastavení telefonu nebo prohlížeče.',
  'service-not-allowed': 'Telefon tady rozpoznávání hlasu nedovolí. Zkus mikrofon na klávesnici.',
  'no-speech': 'Nic jsem nezaslechl. Zkus to znovu.',
  'audio-capture': 'Mikrofon se nepodařilo zapnout.',
  network: 'Rozpoznání hlasu potřebuje internet.',
};

/** Poslouchá jednu větu česky. Řeč převádí na text služba telefonu nebo prohlížeče, ne tato aplikace. */
export function listen({ onText, onDone, onError }: { onText: (text: string) => void; onDone: (text: string) => void; onError: (message: string) => void }): () => void {
  const Class = find();
  if (!Class) {
    onError('Tenhle prohlížeč rozpoznávání hlasu neumí. Zkus mikrofon na klávesnici.');
    return () => {};
  }
  const r = new Class();
  let text = '';
  let failed = false;
  let stopped = false;
  r.lang = 'cs-CZ';
  r.interimResults = true;
  r.onresult = (e) => {
    text = Array.from(e.results, (x) => x[0]?.transcript ?? '').join(' ').trim();
    onText(text);
  };
  r.onerror = (e) => {
    failed = true;
    if (!stopped) onError(ERRORS[e.error] ?? 'Hlas se nepodařilo rozpoznat. Zkus to znovu.');
  };
  r.onend = () => {
    if (failed || stopped) return;
    if (text) onDone(text);
    else onError(ERRORS['no-speech']!);
  };
  try {
    r.start();
  } catch {
    onError('Mikrofon se nepodařilo zapnout.');
  }
  return () => {
    stopped = true;
    r.abort();
  };
}
