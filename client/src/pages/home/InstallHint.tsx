import { Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IconButton } from '../../components/Button';
import { platform, useInstall } from '../../lib/install';

const KEY = 'nd-install-hint';

/** Připomene přidání na plochu. Jen na telefonu v prohlížeči a jen do prvního zavření. */
export function InstallHint() {
  const { installed } = useInstall();
  const [hidden, setHidden] = useState(() => localStorage.getItem(KEY) === '1');
  if (hidden || installed || platform() === 'desktop') return null;
  return (
    <div className="nd-device">
      <Smartphone size={20} aria-hidden />
      <span>
        <strong>Přidej si aplikaci na plochu</strong>
        <Link className="nd-link" to="/nastaveni?tab=aplikace">
          Ukázat, jak na to
        </Link>
      </span>
      <IconButton
        label="Skrýt"
        icon={<X size={18} />}
        variant="ghost"
        onClick={() => {
          localStorage.setItem(KEY, '1');
          setHidden(true);
        }}
      />
    </div>
  );
}
