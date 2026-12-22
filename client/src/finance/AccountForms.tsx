import { useState } from 'react';
import { ACCOUNT_LABELS, archiveAccount, saveAccount, savePersonal, type Account, type Sharing, TYPE_LABELS } from '../api/finance';
import { Button, FormField } from '../components';
import { useAction } from '../hooks/useAction';
import { todayISO } from '../lib/dates';
import { parseMoney, toInput } from '../lib/money';
import { AccountField, MoneyField, SharingField, sharingError } from './fields';
import { FormModal } from './FormModal';

const PRIVATE: Sharing = { visibility: 'private', allowed: [] };

export function AccountForm({ edit, onClose }: { edit?: Account; onClose: () => void }) {
  const [name, setName] = useState(edit?.name ?? '');
  const [kind, setKind] = useState(edit?.kind ?? 'bank');
  const [opening, setOpening] = useState(edit ? (edit.opening_balance < 0 ? '-' : '') + toInput(Math.abs(edit.opening_balance)) : '');
  const [sharing, setSharing] = useState<Sharing>(edit ? { visibility: edit.visibility, allowed: edit.allowed_user_ids } : PRIVATE);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const submit = async () => {
    const minus = opening.trim().startsWith('-');
    const value = opening.trim() ? parseMoney(opening.trim().replace(/^-/, '')) : 0;
    if (!name.trim()) return setError('Pojmenuj účet.');
    if (value === null) return setError('Zůstatek není platné číslo.');
    const problem = sharingError(sharing, false);
    if (problem) return setError(problem);
    setError(null);
    if (await run(() => saveAccount({ name, kind, openingBalance: minus ? -value : value, sharing }, edit?.id), 'Účet je uložený.')) onClose();
  };
  return (
    <FormModal title={edit ? 'Upravit účet' : 'Nový účet'} submit="Uložit účet" error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <FormField label="Název" value={name} maxLength={40} placeholder="Třeba Běžný účet" onChange={(e) => setName(e.target.value)} />
      <FormField as="select" label="Druh" value={kind} onChange={(e) => setKind(e.target.value)}>
        {Object.entries(ACCOUNT_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </FormField>
      <FormField label="Počáteční zůstatek v Kč" inputMode="text" value={opening} placeholder="0" hint="Kolik na něm bylo, než sem začneš zapisovat. Dál se počítá sám." onChange={(e) => setOpening(e.target.value)} />
      <SharingField value={sharing} onChange={setSharing} />
      {edit && (
        <Button variant="ghost" onClick={() => void run(() => archiveAccount(edit.id), 'Účet je skrytý.').then((ok) => ok && onClose())}>
          Skrýt účet
        </Button>
      )}
    </FormModal>
  );
}

export function TransferForm({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [day, setDay] = useState(todayISO());
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const submit = async () => {
    const value = parseMoney(amount);
    if (!value) return setError('Zadej částku větší než nula.');
    if (!from || !to) return setError('Vyber oba účty.');
    setError(null);
    const save = () =>
      savePersonal({ type: 'transfer', title: TYPE_LABELS.transfer, amount: value, day, done: true, categoryId: null, accountId: from, toAccountId: to, note: '', counterparty: '', sharing: PRIVATE });
    if (await run(save, 'Převod je zapsaný.')) onClose();
  };
  return (
    <FormModal title="Převod mezi účty" submit="Zapsat převod" error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <MoneyField label="Částka" value={amount} onChange={setAmount} />
      <AccountField label="Z účtu" required value={from} exclude={to} onChange={setFrom} />
      <AccountField label="Na účet" required value={to} exclude={from} onChange={setTo} />
      <FormField label="Datum" type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} />
      <p className="nd-muted nd-small">Převod se nepočítá jako výdaj ani příjem.</p>
    </FormModal>
  );
}

const DEBTS = ['loan', 'receivable', 'liability'] as const;
type Debt = (typeof DEBTS)[number];
const DEBT_HINTS: Record<Debt, string> = {
  loan: 'Peníze ti přišly a budeš je splácet. Nepočítá se jako příjem.',
  receivable: 'Půjčené peníze čekáš zpátky. Nepočítá se jako výdaj.',
  liability: 'Dluh bez toho, aby ti teď přišly peníze, třeba nedoplatek.',
};

export function DebtForm({ onClose }: { onClose: () => void }) {
  const [type, setType] = useState<Debt>('loan');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [who, setWho] = useState('');
  const [day, setDay] = useState(todayISO());
  const [due, setDue] = useState('');
  const [account, setAccount] = useState<string | null>(null);
  const [sharing, setSharing] = useState<Sharing>(PRIVATE);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const submit = async () => {
    const value = parseMoney(amount);
    if (!value) return setError('Zadej částku větší než nula.');
    const problem = sharingError(sharing, false);
    if (problem) return setError(problem);
    setError(null);
    const save = () =>
      savePersonal({ type, title: title.trim() || who.trim() || TYPE_LABELS[type], amount: value, day, done: true, dueOn: due || null, categoryId: null, accountId: type === 'liability' ? null : account, note: '', counterparty: who, sharing });
    if (await run(save, 'Dluh je zapsaný.')) onClose();
  };
  return (
    <FormModal title="Nový dluh nebo půjčka" submit="Uložit" error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <FormField as="select" label="Co zapisuješ" value={type} hint={DEBT_HINTS[type]} onChange={(e) => setType(e.target.value as Debt)}>
        {DEBTS.map((d) => (
          <option key={d} value={d}>
            {TYPE_LABELS[d]}
          </option>
        ))}
      </FormField>
      <MoneyField label="Částka" value={amount} onChange={setAmount} />
      <FormField label="S kým" value={who} maxLength={80} placeholder="Jméno nebo firma" onChange={(e) => setWho(e.target.value)} />
      <FormField label="Název (nepovinné)" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      <div className="nd-form__row">
        <FormField label="Datum" type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} />
        <FormField label="Vrátit do (nepovinné)" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </div>
      {type !== 'liability' && <AccountField label={type === 'loan' ? 'Na účet' : 'Z účtu'} value={account} onChange={setAccount} />}
      <SharingField value={sharing} onChange={setSharing} />
    </FormModal>
  );
}
