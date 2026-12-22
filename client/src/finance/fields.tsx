import { Check, Plus, UserRound, Users } from 'lucide-react';
import { useId, useState } from 'react';
import { createCategory, useAccounts, useCategories, type Category, type Sharing } from '../api/finance';
import { useMembers } from '../api/hooks';
import type { Visibility } from '../api/types';
import { useCurrentUser, useHousehold } from '../auth/AuthContext';
import { Button, FormField, ProfileAvatar, Segmented } from '../components';
import { useAction } from '../hooks/useAction';
import { displayName } from '../lib/format';
import { categoryIcon } from '../lib/icons';
import { formatMoney, toInput } from '../lib/money';
import { resolveSplit, restFor, type SplitMode, type SplitState } from '../lib/split';

/** Velké políčko na částku; na telefonu otevře číselnou klávesnici. */
export function MoneyField({ label, value, onChange, error, hint }: { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string }) {
  const id = useId();
  return (
    <div className="nd-field">
      <label className="nd-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="nd-money">
        <input
          id={id}
          className="nd-money__input"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <span aria-hidden>Kč</span>
      </div>
      {(error || hint) && (
        <span id={`${id}-note`} className={error ? 'nd-field__error' : 'nd-field__hint'} role={error ? 'alert' : undefined}>
          {error ?? hint}
        </span>
      )}
    </div>
  );
}

const VISIBLE_CATEGORIES = 8;

export function CategoryPicker({ kind, shared, value, onChange }: { kind: 'expense' | 'income'; shared: boolean; value: string | null; onChange: (id: string | null) => void }) {
  const user = useCurrentUser();
  const household = useHousehold();
  const { data = [] } = useCategories();
  const { busy, run } = useAction();
  const [more, setMore] = useState(false);
  const [name, setName] = useState<string | null>(null);
  // Společný záznam smí mít jen kategorii, kterou vidí všichni.
  const usable = data.filter((c) => c.kind === kind && (!c.archived || c.id === value) && (!shared || !c.owner_id));
  const shown = more ? usable : usable.filter((c, i) => i < VISIBLE_CATEGORIES || c.id === value);
  const canCreate = !shared || household.role === 'admin';

  const create = async () => {
    const text = name?.trim();
    if (!text) return;
    let created: Category | null = null;
    const ok = await run(async () => {
      created = await createCategory({ name: text, kind, icon: 'tag', ...(shared ? { householdId: household.id } : { ownerId: user.id }) });
    });
    if (ok && created) {
      onChange((created as Category).id);
      setName(null);
    }
  };

  return (
    <fieldset className="nd-fieldset">
      <legend className="nd-field__label">Kategorie</legend>
      <div className="nd-chips">
        {shown.map((c) => {
          const Icon = categoryIcon(c.icon);
          return (
            <button key={c.id} type="button" className="nd-chip" aria-pressed={c.id === value} onClick={() => onChange(c.id === value ? null : c.id)}>
              <Icon size={15} aria-hidden />
              {c.name}
            </button>
          );
        })}
        {!more && usable.length > shown.length && (
          <button type="button" className="nd-chip nd-chip--quiet" onClick={() => setMore(true)}>
            Další
          </button>
        )}
        {canCreate && name === null && (
          <button type="button" className="nd-chip nd-chip--quiet" onClick={() => setName('')}>
            <Plus size={15} aria-hidden />
            Vlastní
          </button>
        )}
      </div>
      {name !== null && (
        <div className="nd-inline-add">
          <input
            className="nd-field__control"
            aria-label="Název nové kategorie"
            placeholder={shared ? 'Nová společná kategorie' : 'Nová vlastní kategorie'}
            maxLength={40}
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void create();
              }
            }}
          />
          <Button onClick={() => void create()} loading={busy} disabled={!name.trim()}>
            Přidat
          </Button>
        </div>
      )}
    </fieldset>
  );
}

/** Kdo záznam uvidí, určuje jen jeho vlastník (owner). Ostatním, kdo ho smí upravit, se volba jen vypíše. */
export function SharingField({ value, onChange, shared = false, owner }: { value: Sharing; onChange: (v: Sharing) => void; shared?: boolean; owner?: string | null }) {
  const user = useCurrentUser();
  const members = useMembers().data ?? [];
  const others = members.filter((m) => m.id !== user.id);
  if (!others.length) return null;
  if (owner && owner !== user.id) {
    const author = members.find((m) => m.id === owner);
    const names = members.filter((m) => m === author || value.allowed.includes(m.id)).map(displayName);
    return (
      <p className="nd-muted nd-small">
        Záznam vidí {value.visibility === 'shared' ? 'celá domácnost' : names.join(', ')}. Změnit to může jen {author ? displayName(author) : 'jeho vlastník'}.
      </p>
    );
  }
  const options: { value: Visibility; label: string }[] = shared
    ? [
        { value: 'shared', label: 'Celá domácnost' },
        { value: 'selected', label: 'Jen vybraní' },
      ]
    : [
        { value: 'private', label: 'Jen já' },
        { value: 'selected', label: 'Vybraní' },
        { value: 'shared', label: 'Celá domácnost' },
      ];
  return (
    <fieldset className="nd-fieldset">
      <legend className="nd-field__label">Kdo to uvidí</legend>
      <Segmented<Visibility> label="Kdo to uvidí" value={value.visibility} onChange={(visibility) => onChange({ ...value, visibility })} options={options} />
      {value.visibility === 'selected' && (
        <div className="nd-chips">
          {others.map((m) => {
            const on = value.allowed.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                className="nd-chip"
                aria-pressed={on}
                onClick={() => onChange({ ...value, allowed: on ? value.allowed.filter((id) => id !== m.id) : [...value.allowed, m.id] })}
              >
                {on && <Check size={15} aria-hidden />}
                {displayName(m)}
              </button>
            );
          })}
        </div>
      )}
      {value.visibility === 'selected' && shared && <p className="nd-field__hint">Kdo se na platbě podílí, uvidí ji vždy.</p>}
    </fieldset>
  );
}

export const sharingError = (s: Sharing, shared: boolean) => (s.visibility === 'selected' && !shared && !s.allowed.length ? 'Vyber, kdo to uvidí.' : null);

const MODES: { value: SplitMode; label: string }[] = [
  { value: 'equal', label: 'Rovným dílem' },
  { value: 'percent', label: 'Procenta' },
  { value: 'manual', label: 'Vlastní částky' },
];

/** Rozdělení mezi členy. Součet vždy ukazuje, jestli už sedí na částku. */
export function SplitField({ total, value, onChange }: { total: number; value: SplitState; onChange: (v: SplitState) => void }) {
  const members = useMembers().data ?? [];
  const { shares, error } = resolveSplit(value, total);
  const amountOf = new Map(shares.map((s) => [s.user_id, s.amount]));
  const setValue = (id: string, v: string) => onChange({ ...value, values: { ...value.values, [id]: v } });
  const setMode = (mode: SplitMode) => {
    // Při přepnutí se předvyplní to, co už platilo.
    const values: Record<string, string> = {};
    if (mode === 'manual') for (const [id, amount] of amountOf) values[id] = toInput(amount);
    if (mode === 'percent') value.members.forEach((id, i) => (values[id] = String(Math.floor(100 / value.members.length) + (i < 100 % value.members.length ? 1 : 0))));
    onChange({ ...value, mode, values });
  };
  return (
    <fieldset className="nd-fieldset">
      <legend className="nd-field__label">Rozdělení</legend>
      <Segmented<SplitMode> label="Způsob rozdělení" value={value.mode} onChange={setMode} options={MODES} />
      <ul className="nd-split">
        {members.map((m) => {
          const on = value.members.includes(m.id);
          return (
            <li key={m.id} className={on ? undefined : 'nd-split__off'}>
              <label className="nd-split__who">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => onChange({ ...value, members: on ? value.members.filter((id) => id !== m.id) : members.filter((x) => x.id === m.id || value.members.includes(x.id)).map((x) => x.id) })}
                />
                <ProfileAvatar person={m} size={28} />
                {displayName(m)}
              </label>
              {on && value.mode === 'manual' && (
                <>
                  <button type="button" className="nd-link" onClick={() => setValue(m.id, toInput(restFor(value, m.id, total)) || '0')}>
                    Zbytek
                  </button>
                  <span className="nd-money nd-money--small">
                    <input className="nd-money__input" inputMode="decimal" autoComplete="off" placeholder="0" aria-label={`Podíl: ${displayName(m)}`} value={value.values[m.id] ?? ''} onChange={(e) => setValue(m.id, e.target.value)} />
                    <span aria-hidden>Kč</span>
                  </span>
                </>
              )}
              {on && value.mode === 'percent' && (
                <span className="nd-money nd-money--small">
                  <input className="nd-money__input" inputMode="decimal" autoComplete="off" placeholder="0" aria-label={`Procenta: ${displayName(m)}`} value={value.values[m.id] ?? ''} onChange={(e) => setValue(m.id, e.target.value)} />
                  <span aria-hidden>%</span>
                </span>
              )}
              {on && value.mode !== 'manual' && <strong className="nd-split__amount">{formatMoney(amountOf.get(m.id) ?? 0)}</strong>}
            </li>
          );
        })}
      </ul>
      {total > 0 && (
        <p className={error ? 'nd-field__error' : 'nd-split__ok'} role="status">
          {error ?? `Rozděleno celých ${formatMoney(total)}`}
        </p>
      )}
    </fieldset>
  );
}

/** Přepínač osobní / společné. */
export function ScopeField({ shared, onChange, disabled }: { shared: boolean; onChange: (shared: boolean) => void; disabled?: boolean }) {
  return (
    <div className="nd-scope" role="group" aria-label="Komu patří">
      <button type="button" aria-pressed={!shared} disabled={disabled} onClick={() => onChange(false)}>
        <UserRound size={18} aria-hidden />
        Osobní
      </button>
      <button type="button" aria-pressed={shared} disabled={disabled} onClick={() => onChange(true)}>
        <Users size={18} aria-hidden />
        Společné
      </button>
    </div>
  );
}

/** Výběr vlastního účtu. Bez založených účtů se vůbec neukazuje. */
export function AccountField({ value, onChange, label = 'Účet', required, exclude }: { value: string | null; onChange: (id: string | null) => void; label?: string; required?: boolean; exclude?: string | null }) {
  const user = useCurrentUser();
  const own = (useAccounts().data ?? []).filter((a) => a.owner_id === user.id && a.id !== exclude);
  if (!own.length && !required) return null;
  return (
    <FormField as="select" label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{required ? 'Vyber účet' : 'Neuvedeno'}</option>
      {own.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name} ({formatMoney(a.balance)})
        </option>
      ))}
    </FormField>
  );
}
