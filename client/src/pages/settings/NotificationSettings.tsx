import { BellRing } from 'lucide-react';
import { useState } from 'react';
import { NOTIFICATION_TYPES, saveNotificationSettings, useNotificationSettings, type NotificationSettings as Settings } from '../../api/notifications';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, ErrorState, FormField, LoadingState, Switch } from '../../components';
import { useAction } from '../../hooks/useAction';
import { canNotify } from '../../hooks/useNotifier';
import { useToast } from '../../hooks/useToast';

const LEAD = [
  [0, 'V den splatnosti'],
  [1, 'Den předem'],
  [2, '2 dny předem'],
  [3, '3 dny předem'],
  [7, 'Týden předem'],
  [14, '2 týdny předem'],
] as const;
const REPEAT = [
  [0, 'Jen jednou'],
  [1, 'Každý den'],
  [3, 'Každé 3 dny'],
  [7, 'Každý týden'],
] as const;

/** Povolení systémových oznámení je věc telefonu nebo prohlížeče, aplikace o něj může jen požádat. */
function DevicePermission() {
  const toast = useToast();
  const [state, setState] = useState(canNotify() ? Notification.permission : 'unsupported');
  const ios = /iphone|ipad/i.test(navigator.userAgent);
  const text = {
    granted: 'Oznámení jsou na tomhle zařízení povolená.',
    denied: 'Oznámení jsou zakázaná. Povolíš je v nastavení telefonu nebo prohlížeče.',
    default: 'Povol oznámení, ať se připomínky ukážou, i když máš aplikaci na pozadí.',
    unsupported: ios ? 'Na iPhonu nejdřív přidej aplikaci na plochu (Sdílet, Přidat na plochu) a otevři ji odtamtud.' : 'Tenhle prohlížeč oznámení neumí.',
  }[state];
  return (
    <div className="nd-device">
      <BellRing size={20} aria-hidden />
      <span>
        <strong>Toto zařízení</strong>
        <span className="nd-muted nd-small">{text}</span>
      </span>
      {state === 'default' && (
        <Button
          onClick={() =>
            void Notification.requestPermission().then((p) => {
              setState(p);
              if (p === 'granted') toast('Oznámení jsou zapnutá.', 'success');
            })
          }
        >
          Povolit
        </Button>
      )}
    </div>
  );
}

export function NotificationSettings() {
  const user = useCurrentUser();
  const query = useNotificationSettings();
  const { busy, run } = useAction();
  if (query.isPending) return <LoadingState rows={6} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const s = query.data;
  const save = (patch: Partial<Omit<Settings, 'user_id'>>) => void run(() => saveNotificationSettings(user.id, patch));
  return (
    <div className="nd-form">
      <DevicePermission />
      <div>
        {NOTIFICATION_TYPES.map((t) => (
          <Switch
            key={t.id}
            label={t.label}
            text={t.text}
            checked={!s.disabled.includes(t.id)}
            disabled={busy}
            onChange={(on) => save({ disabled: on ? s.disabled.filter((d) => d !== t.id) : [...s.disabled, t.id] })}
          />
        ))}
      </div>
      <div className="nd-form__row">
        <FormField as="select" label="Splatnost připomenout" value={s.lead_days} disabled={busy} onChange={(e) => save({ lead_days: Number(e.target.value) })}>
          {LEAD.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </FormField>
        <FormField as="select" label="Nezaplacené připomínat znovu" value={s.repeat_days} disabled={busy} onChange={(e) => save({ repeat_days: Number(e.target.value) })}>
          {REPEAT.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </FormField>
      </div>
      <Switch
        label="Tichý režim"
        text="V nastavených hodinách se nic neozve. Upozornění najdeš pod zvonkem."
        checked={s.quiet_from !== null}
        disabled={busy}
        onChange={(on) => save(on ? { quiet_from: '22:00', quiet_to: '07:00' } : { quiet_from: null, quiet_to: null })}
      />
      {s.quiet_from && s.quiet_to && (
        <div className="nd-form__pair">
          <FormField label="Od" type="time" defaultValue={s.quiet_from.slice(0, 5)} onBlur={(e) => e.target.value && save({ quiet_from: e.target.value })} />
          <FormField label="Do" type="time" defaultValue={s.quiet_to.slice(0, 5)} onBlur={(e) => e.target.value && save({ quiet_to: e.target.value })} />
        </div>
      )}
      <Switch label="Zvuk" text="Hlasitost a ztlumení se řídí nastavením telefonu." checked={s.sound} disabled={busy} onChange={(sound) => save({ sound })} />
    </div>
  );
}
