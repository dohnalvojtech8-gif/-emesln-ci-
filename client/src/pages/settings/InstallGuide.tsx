import { CheckCircle2, Smartphone } from 'lucide-react';
import { Button } from '../../components';
import { platform, useInstall, type Platform } from '../../lib/install';

const STEPS: Record<Platform, { title: string; steps: string[] }> = {
  ios: {
    title: 'iPhone a iPad',
    steps: ['Otevři tuhle stránku v prohlížeči Safari.', 'Klepni na Sdílet. Když tlačítko nevidíš, je pod třemi tečkami.', 'Vyber Přidat na plochu a potvrď Přidat.', 'Otevři Náš domov z plochy a přihlas se. Teprve tam jde zapnout oznámení.'],
  },
  android: {
    title: 'Telefon s Androidem',
    steps: ['Otevři tuhle stránku v prohlížeči Chrome.', 'Klepni na tři tečky vpravo nahoře.', 'Vyber Přidat na plochu a potom Nainstalovat.', 'Otevři Náš domov z plochy a povol oznámení.'],
  },
  desktop: {
    title: 'Počítač',
    steps: ['V Chromu nebo Edge klikni na ikonu instalace vpravo v řádku s adresou.', 'V Safari na Macu vyber Soubor a Přidat do Docku.', 'Aplikace pak má vlastní okno a ikonu jako každá jiná.'],
  },
};

/** Jak dostat aplikaci na plochu. Nejdřív zařízení, na kterém uživatel právě je. */
export function InstallGuide() {
  const { ready, installed, install } = useInstall();
  const here = platform();
  const order = (Object.keys(STEPS) as Platform[]).sort((a, b) => Number(b === here) - Number(a === here));
  return (
    <div className="nd-form">
      <div className="nd-device">
        {installed ? <CheckCircle2 size={20} aria-hidden /> : <Smartphone size={20} aria-hidden />}
        <span>
          <strong>{installed ? 'Aplikace je na tomhle zařízení nainstalovaná' : 'Přidej si Náš domov na plochu'}</strong>
          <span className="nd-muted nd-small">{installed ? 'Nové verze se stahují samy.' : 'Otevře se jedním klepnutím přes celou obrazovku a umí posílat oznámení.'}</span>
        </span>
        {ready && !installed && (
          <Button variant="primary" onClick={() => void install()}>
            Nainstalovat
          </Button>
        )}
      </div>
      {order.map((p) => (
        <section key={p} className="nd-install">
          <h3>{STEPS[p].title}</h3>
          <ol>
            {STEPS[p].steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
