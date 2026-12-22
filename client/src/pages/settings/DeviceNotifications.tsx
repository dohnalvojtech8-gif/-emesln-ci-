import { BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { errorMessage } from '../../api/client';
import { connectDevice, pushTurnedOff, setPush, type PushState } from '../../api/push';
import { Button } from '../../components';
import { canNotify } from '../../hooks/useNotifier';
import { useToast } from '../../hooks/useToast';

const TEXT = {
  on: 'Zapnuto. Oznámení přijdou, i když je aplikace zavřená.',
  background: 'Zapnuto. Oznámení se ukážou, když aplikace běží na pozadí.',
  off: 'Vypnuto. Upozornění najdeš jen v aplikaci.',
  denied: 'Oznámení jsou zakázaná. Povolíš je v nastavení telefonu nebo prohlížeče.',
  default: 'Povol oznámení, ať ti připomínky a zprávy přijdou i mimo aplikaci.',
};

/** Oznámení na tomhle zařízení. Povolení patří telefonu nebo prohlížeči, aplikace o něj může jen požádat. */
export function DeviceNotifications() {
  const toast = useToast();
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(canNotify() ? Notification.permission : 'unsupported');
  const [state, setState] = useState<PushState>(pushTurnedOff() ? 'off' : 'background');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (permission === 'granted' && !pushTurnedOff()) connectDevice().then(setState, () => {});
  }, [permission]);

  const change = async (on: boolean) => {
    setBusy(true);
    try {
      const now = permission === 'default' ? await Notification.requestPermission() : permission;
      setPermission(now);
      if (now === 'granted') setState(await setPush(on));
    } catch (err) {
      toast(errorMessage(err, 'Oznámení se nepodařilo nastavit.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const ios = /iphone|ipad/i.test(navigator.userAgent);
  const text =
    permission === 'unsupported'
      ? ios
        ? 'Na iPhonu nejdřív přidej aplikaci na plochu (Sdílet, Přidat na plochu) a otevři ji odtamtud.'
        : 'Tenhle prohlížeč oznámení neumí.'
      : TEXT[permission === 'granted' ? state : permission];
  return (
    <div className="nd-device">
      <BellRing size={20} aria-hidden />
      <span>
        <strong>Toto zařízení</strong>
        <span className="nd-muted nd-small" aria-live="polite">
          {text}
        </span>
      </span>
      {(permission === 'default' || permission === 'granted') && (
        <Button loading={busy} onClick={() => void change(permission === 'default' || state === 'off')}>
          {permission === 'default' ? 'Povolit' : state === 'off' ? 'Zapnout' : 'Vypnout'}
        </Button>
      )}
    </div>
  );
}
