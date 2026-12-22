import { useState } from 'react';
import { GURU_PARTS, saveGuruSettings, useGuru, useGuruSettings, type GuruSettings } from '../../api/guru';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, ErrorState, FormField, LoadingState, Switch } from '../../components';
import { MoneyField } from '../../finance/fields';
import { useAction } from '../../hooks/useAction';
import { formatMoney, parseMoney, toInput } from '../../lib/money';

const FREQUENCY = [
  ['day', 'Každý den'],
  ['week', 'Jednou týdně'],
  ['month', 'Jednou měsíčně'],
] as const;

export function GuruSettingsForm() {
  const settings = useGuruSettings();
  if (settings.isPending) return <LoadingState rows={6} />;
  if (settings.isError) return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
  return <Form settings={settings.data} />;
}

function Form({ settings: s }: { settings: GuruSettings }) {
  const user = useCurrentUser();
  const { busy, run } = useAction();
  const save = (patch: Parameters<typeof saveGuruSettings>[1], done?: string) => void run(() => saveGuruSettings(user.id, patch), done);
  return (
    <div className="nd-form">
      <Switch label="Finanční guru" text="Počítá z tvých záznamů. Osobní rozbor vidíš jen ty." checked={s.enabled} disabled={busy} onChange={(on) => save({ enabled: on }, on ? 'Guru je zapnutý.' : 'Guru je vypnutý.')} />
      {s.enabled && (
        <>
          <Reserve key={s.reserve ?? 'auto'} settings={s} busy={busy} save={save} />
          <FormField as="select" label="Jak často poslat souhrn" value={s.frequency} disabled={busy} onChange={(e) => save({ frequency: e.target.value as GuruSettings['frequency'] }, 'Uloženo.')} hint="Upozornění guru jde úplně vypnout v nastavení upozornění.">
            {FREQUENCY.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </FormField>
          <h3 className="nd-subhead">Co má guru dělat</h3>
          <div>
            {GURU_PARTS.map((p) => (
              <Switch key={p.id} label={p.label} text={p.text} checked={!s.disabled.includes(p.id)} disabled={busy} onChange={(on) => save({ disabled: on ? s.disabled.filter((d) => d !== p.id) : [...s.disabled, p.id] })} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Rezerva na účtu: navrhne ji guru, nebo si ji člověk určí sám. */
function Reserve({ settings: s, busy, save }: { settings: GuruSettings; busy: boolean; save: (patch: Parameters<typeof saveGuruSettings>[1], done?: string) => void }) {
  const suggested = useGuru().data?.money;
  const own = s.reserve !== null;
  const [text, setText] = useState(toInput(s.reserve));
  const [error, setError] = useState<string>();
  return (
    <>
      <Switch
        label="Vlastní výše rezervy"
        text={own ? 'Guru počítá s tvojí částkou.' : suggested ? `Teď guru navrhuje ${formatMoney(suggested.reserve)} podle výdajů a stálosti příjmů.` : 'Výši navrhuje guru.'}
        checked={own}
        disabled={busy}
        onChange={(on) => save({ reserve: on ? (suggested?.reserve ?? 0) : null }, 'Uloženo.')}
      />
      {own && (
        <>
          <MoneyField label="Kolik má na účtu vždy zůstat" value={text} onChange={setText} error={error} />
          <Button
            loading={busy}
            onClick={() => {
              const amount = text.trim() ? parseMoney(text) : 0;
              if (amount === null) return setError('Zadej částku číslem.');
              setError(undefined);
              save({ reserve: amount }, 'Rezerva je uložená.');
            }}
          >
            Uložit rezervu
          </Button>
        </>
      )}
    </>
  );
}
