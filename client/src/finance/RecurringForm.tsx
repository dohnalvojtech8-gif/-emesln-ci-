import { useState } from 'react';
import { pendingTerms, proposeRecurring, saveRecurring, sharesOf, useCategories, type Recurring, type RepeatUnit, type Sharing } from '../api/finance';
import { useMembers } from '../api/hooks';
import { useCurrentUser } from '../auth/AuthContext';
import { FormField, Segmented } from '../components';
import { useAction } from '../hooks/useAction';
import { addDays, todayISO } from '../lib/dates';
import { guessCategoryKey } from '../lib/icons';
import { parseMoney, toInput } from '../lib/money';
import { equalSplit, resolveSplit, splitFromShares, type SplitState } from '../lib/split';
import { AccountField, CategoryPicker, MoneyField, ScopeField, SharingField, sharingError, SplitField } from './fields';
import { FormModal } from './FormModal';

const PRESETS: { value: string; label: string; unit: RepeatUnit; every: number }[] = [
  { value: 'month1', label: 'Každý měsíc', unit: 'month', every: 1 },
  { value: 'week1', label: 'Každý týden', unit: 'week', every: 1 },
  { value: 'week2', label: 'Každé 2 týdny', unit: 'week', every: 2 },
  { value: 'month3', label: 'Každé 3 měsíce', unit: 'month', every: 3 },
  { value: 'month6', label: 'Každých 6 měsíců', unit: 'month', every: 6 },
  { value: 'year1', label: 'Každý rok', unit: 'year', every: 1 },
];
const UNITS: Record<RepeatUnit, string> = { day: 'dní', week: 'týdnů', month: 'měsíců', year: 'let' };

export function repeatLabel(unit: string, every: number): string {
  return PRESETS.find((p) => p.unit === unit && p.every === every)?.label ?? (every === 1 ? 'Každý den' : `Jednou za ${every} ${UNITS[unit as RepeatUnit]}`);
}

export function RecurringForm({ edit, onClose }: { edit?: Recurring; onClose: () => void }) {
  const user = useCurrentUser();
  const members = useMembers().data ?? [];
  const categories = useCategories().data ?? [];
  const { busy, run } = useAction();
  // Upravuje se to, o čem se zrovna jedná: rozpracovaný návrh má přednost před platnými podmínkami.
  const old = edit ? (pendingTerms(edit) ?? { ...edit, shares: sharesOf(edit) }) : null;

  const [type, setType] = useState<'expense' | 'income'>((edit?.type as 'expense') ?? 'expense');
  const [amountText, setAmount] = useState(toInput(old?.amount));
  const [title, setTitle] = useState(old?.title ?? '');
  const [category, setCategory] = useState<string | null | undefined>(old ? old.category_id : undefined);
  const [shared, setShared] = useState(edit ? edit.household_id !== null : false);
  const [split, setSplit] = useState<SplitState | null>(old?.shares.length ? splitFromShares(old.shares, old.amount) : null);
  const [unit, setUnit] = useState<RepeatUnit>((old?.unit as RepeatUnit) ?? 'month');
  const [every, setEvery] = useState(String(old?.every ?? 1));
  const preset = PRESETS.find((p) => p.unit === unit && String(p.every) === every)?.value ?? 'custom';
  const [custom, setCustom] = useState(preset === 'custom');
  const [startOn, setStart] = useState(old?.start_on ?? addDays(todayISO(), 1));
  const [endOn, setEnd] = useState(old?.end_on ?? '');
  const [account, setAccount] = useState<string | null>(edit?.account_id ?? null);
  const [sharing, setSharing] = useState<Sharing>({ visibility: old?.visibility ?? 'private', allowed: old?.allowed_user_ids ?? [] });
  const [note, setNote] = useState(old?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const amount = parseMoney(amountText);
  const guessed = categories.find((c) => c.key === guessCategoryKey(title) && c.kind === type)?.id ?? null;
  const categoryId = category === undefined ? guessed : category;
  const currentSplit = split ?? equalSplit(members.map((m) => m.id));
  const { shares, error: splitError } = shared ? resolveSplit(currentSplit, amount ?? 0) : { shares: [], error: null };
  const needsApproval = shared && shares.some((s) => s.user_id !== user.id);

  const submit = async () => {
    const times = Number(every);
    if (!amount) return setError('Zadej částku větší než nula.');
    if (!title.trim()) return setError('Napiš, za co se platí.');
    if (!Number.isInteger(times) || times < 1 || times > 365) return setError('Opakování zadej jako číslo od 1 do 365.');
    if (!startOn) return setError('Zadej datum první platby.');
    if (endOn && endOn < startOn) return setError('Konec nemůže být před začátkem.');
    const problem = splitError ?? sharingError(sharing, shared);
    if (problem) return setError(problem);
    setError(null);
    const input = { type, title, amount, categoryId, accountId: account, unit, every: times, startOn, endOn: endOn || null, note, sharing };
    const ok = await run(
      () => (shared ? proposeRecurring(input, shares, edit?.id) : saveRecurring(input, edit?.id)),
      needsApproval ? 'Návrh je odeslaný ke schválení.' : 'Pravidelná platba je uložená.',
    );
    if (ok) onClose();
  };

  return (
    <FormModal title={edit ? (shared ? 'Navrhnout změnu' : 'Upravit pravidelnou platbu') : 'Nová pravidelná platba'} submit={needsApproval ? 'Poslat ke schválení' : 'Uložit'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <MoneyField label="Částka" value={amountText} onChange={setAmount} />
      <FormField label="Název" value={title} maxLength={120} autoComplete="off" placeholder="Třeba nájem nebo Netflix" onChange={(e) => setTitle(e.target.value)} />
      {!edit && (
        <ScopeField
          shared={shared}
          onChange={(next) => {
            setShared(next);
            setSharing({ visibility: next ? 'shared' : 'private', allowed: [] });
            if (next) setType('expense');
          }}
        />
      )}
      {!edit && !shared && (
        <Segmented
          label="Výdaj nebo příjem"
          value={type}
          onChange={(v) => {
            setType(v);
            setCategory(undefined);
          }}
          options={[
            { value: 'expense', label: 'Platím' },
            { value: 'income', label: 'Dostávám' },
          ]}
        />
      )}
      <CategoryPicker kind={type} shared={shared} value={categoryId} onChange={setCategory} />
      {shared && <SplitField total={amount ?? 0} value={currentSplit} onChange={setSplit} />}
      <div className="nd-form__row">
        <FormField
          as="select"
          label="Jak často"
          value={custom ? 'custom' : preset}
          onChange={(e) => {
            const p = PRESETS.find((x) => x.value === e.target.value);
            setCustom(!p);
            if (p) {
              setUnit(p.unit);
              setEvery(String(p.every));
            }
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
          <option value="custom">Vlastní opakování</option>
        </FormField>
        {custom && (
          <div className="nd-form__pair">
            <FormField label="Jednou za" inputMode="numeric" value={every} onChange={(e) => setEvery(e.target.value)} />
            <FormField as="select" label="Jednotka" value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)}>
              {(Object.keys(UNITS) as RepeatUnit[]).map((u) => (
                <option key={u} value={u}>
                  {UNITS[u]}
                </option>
              ))}
            </FormField>
          </div>
        )}
        <FormField label="První platba" type="date" value={startOn} onChange={(e) => setStart(e.target.value)} />
        <FormField label="Konec (nepovinné)" type="date" value={endOn} min={startOn} onChange={(e) => setEnd(e.target.value)} />
      </div>
      {!shared && <AccountField label={type === 'expense' ? 'Z účtu' : 'Na účet'} value={account} onChange={setAccount} />}
      <SharingField shared={shared} value={sharing} onChange={setSharing} />
      <FormField label="Poznámka" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      {needsApproval && <p className="nd-muted nd-small">Platit začne, až ji schválí všichni, kteří se na ní podílejí.{edit?.status === 'active' && ' Do té doby platí původní podmínky.'}</p>}
    </FormModal>
  );
}
