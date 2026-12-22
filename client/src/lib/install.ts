import { useSyncExternalStore } from 'react';

/** Nabídka instalace, kterou umí jen některé prohlížeče (Chrome, Edge, Android). Přijde brzy po načtení, proto se chytá hned. */
interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let prompt: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e as InstallPrompt;
    tell();
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    installed = true;
    tell();
  });
}

export type Platform = 'ios' | 'android' | 'desktop';
export const platformOf = (userAgent: string, touchPoints: number): Platform =>
  // iPad se hlásí jako počítač Mac, prozradí ho dotyková obrazovka.
  /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && touchPoints > 1) ? 'ios' : /android/i.test(userAgent) ? 'android' : 'desktop';
export const platform = () => platformOf(navigator.userAgent, navigator.maxTouchPoints);

/** Běží aplikace z plochy, ne v okně prohlížeče? */
export const runsInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as { standalone?: boolean }).standalone === true;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useInstall = () => ({
  ready: useSyncExternalStore(subscribe, () => prompt !== null),
  installed: useSyncExternalStore(subscribe, () => installed) || runsInstalled(),
  install: async () => {
    const current = prompt;
    if (!current) return;
    // Prohlížeč nabídku pustí jen jednou.
    prompt = null;
    await current.prompt();
    tell();
  },
});
