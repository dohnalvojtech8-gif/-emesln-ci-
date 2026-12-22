import { useMembers } from '../api/hooks';
import { useRealtime } from '../hooks/useRealtime';
import { useOnline } from '../hooks/useOnline';

export function StatusBar() {
  const { connected, online } = useRealtime();
  const browserOnline = useOnline();
  const members = useMembers();
  const state = !browserOnline ? 'Offline – bez připojení k internetu' : connected ? 'Živá synchronizace aktivní' : 'Připojuji se k serveru…';
  return (
    <footer className="nd-statusbar" aria-label="Stav systému">
      <span className="nd-statusbar__item" role="status">
        <span className={`nd-statusbar__dot ${connected && browserOnline ? 'nd-statusbar__dot--ok' : 'nd-statusbar__dot--warn'}`} />
        {state}
      </span>
      <span className="nd-statusbar__item">
        Online: {online.size}/{members.data?.length ?? '–'}
      </span>
      <span className="nd-statusbar__item nd-statusbar__right">Náš domov v{__APP_VERSION__}</span>
    </footer>
  );
}
