import { useState } from 'react';
import { savePersonal, saveShared, useCategories, type ShareStatus, type Sharing, type Transaction, type TransactionType, TYPE_LABELS } from '../api/finance';
import { uploadFile } from '../api/files';
import { useMembers } from '../api/hooks';
import { useCurrentUser } from '../auth/AuthContext';
import { FormField, Segmented } from '../components';
import { PhotoField } from '../files/PhotoField';
import { useAction } from '../hooks/useAction';
import { todayISO } from '../lib/dates';
import { guessCategoryKey } from '../lib/icons';
import { parseMoney, toInput } from '../lib/money';
import { equalSplit, resolveSplit, splitFromShares, type SplitState } from '../lib/split';
import { AccountField, CategoryPicker, MoneyField, ScopeField, SharingField, sharingError, SplitField } from './fields';
import { FormModal } from './FormModal';

const TYPES: Record<'expense' | 'income', TransactionType[]> = { expense: ['expense', 'purchase', 'payment', 'other'], income: ['income', 'sale', 'other'] };
const SCOPE_KEY = 'nd-vydaj-spolecny';

export interface MoneyFormProps {
  kind: 'expense' | 'income';
  /** Úprava existujícího záznamu, u společného i s podíly. */
  edit?: { transaction: Transaction; shares: ShareStatus[] };
  /** Předvyplnění, třeba z opravy. */
  preset?: { title?: string; amount?: number | null; shared?: boolean };
  /** Výdaj z účtenky: nabídne rovnou focení a uloží se jako nákup. */
  receipt?: boolean;
  /** Doplní vazbu na uložený záznam ještě před zavřením formuláře. */
  onSaved?: (id: string, amount: number) => Promise<unknown>;
  onClose: () => void;
}

export function MoneyForm({ kind, edit, preset, receipt, onSaved, onClose }: MoneyFormProps) {
  const user = useCurrentUser();
  const members = useMembers().data ?? [];
  const categories = useCategories().data ?? [];
  const { busy, run } = useAction();
  const old = edit?.transaction;

  const [amountText, setAmount] = useState(toInput(old?.amount ?? preset?.amount));
  const [title, setTitle] = useState(old?.title ?? preset?.title ?? '');
  const [category, setCategory] = useState<string | null | undefined>(old ? old.category_id : undefined);
  const [shared, setShared] = useState(old ? old.household_id !== null : preset?.shared !== undefined ? preset.shared : kind === 'expense' && localStorage.getItem(SCOPE_KEY) === '1');
  const [type, setType] = useState<TransactionType>(old?.type ?? (receipt ? 'purchase' : kind));
  const [photo, setPhoto] = useState<File | null>(null);
  const [done, setDone] = useState(old ? old.status === 'done' : true);
  const [day, setDay] = useState((old && (old.status === 'done' ? old.occurred_on : old.due_on)) || todayISO());
  const [split, setSplit] = useState<SplitState | null>(edit?.shares.length ? splitFromShares(edit.shares, edit.transaction.amount) : null);
  const [sharing, setSharing] = useState<Sharing>({ visibility: old?.visibility ?? (shared ? 'shared' : 'private'), allowed: old?.allowed_user_ids ?? [] });
  const [account, setAccount] = useState<string | null>(old?.account_id ?? null);
  const [note, setNote] = useState(old?.note ?? '');
  const [counterparty, setCounterparty] = useState(old?.counterparty ?? '');
  const [error, setError] = useState<string | null>(null);

  const amount = parseMoney(amountText);
  // Dokud uživatel kategorii nevybere sám, nabídne se podle názvu.
  const guessed = categories.find((c) => c.key === guessCategoryKey(title) && c.kind === kind)?.id ?? null;
  const categoryId = category === undefined ? guessed : category;
  const currentSplit = split ?? equalSplit(members.map((m) => m.id));

  const changeScope = (next: boolean) => {
    setShared(next);
    setSharing({ visibility: next ? 'shared' : 'private', allowed: [] });
    if (next && type === 'other') setType('expense');
    if (next && categories.find((c) => c.id === category)?.owner_id) setCategory(undefined);
    localStorage.setItem(SCOPE_KEY, next ? '1' : '0');
  };

  const submit = async () => {
    if (!amount) return setError('Zadej částku větší než nula.');
    if (!day) return setError('Zadej datum.');
    if (done && day > todayISO()) return setError('Datum je v budoucnosti. Přepni na „Zaplatí se později“.');
    const problem = sharingError(sharing, shared);
    if (problem) return setError(problem);
    const { shares, error: splitError } = shared ? resolveSplit(currentSplit, amount) : { shares: [], error: null };
    if (splitError) return setError(splitError);
    setError(null);
    const common = {
      // Bez názvu se použije kategorie, aby šel výdaj zapsat jen částkou.
      title: title.trim() || categories.find((c) => c.id === categoryId)?.name || TYPE_LABELS[type],
      amount,
      categoryId,
      accountId: done ? account : null,
      note,
      counterparty,
      sharing,
    };
    const ok = await run(
      async () => {
        const id = await (shared
          ? saveShared({ ...common, type: type as 'expense', shares, dueOn: done ? (old?.due_on ?? null) : day, paidOn: done ? day : null }, old?.id)
          : savePersonal({ ...common, type, day, done, dueOn: old?.due_on, direction: kind === 'expense' ? -1 : 1 }, old?.id));
        if (photo) await uploadFile(user.id, photo, { entity: 'transaction', id, kind: 'receipt' });
        await onSaved?.(id, amount);
      },
      old ? 'Změny jsou uložené.' : kind === 'expense' ? 'Výdaj je zapsaný.' : 'Příjem je zapsaný.',
    );
    if (ok) onClose();
  };

  const expense = kind === 'expense';
  return (
    <FormModal title={old ? 'Upravit záznam' : receipt ? 'Nová účtenka' : expense ? 'Nový výdaj' : 'Nový příjem'} submit={old ? 'Uložit změny' : expense ? 'Uložit výdaj' : 'Uložit příjem'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      {receipt && <PhotoField label="Účtenka" value={photo} onChange={setPhoto} />}
      <MoneyField label="Částka" value={amountText} onChange={setAmount} />
      <FormField label={expense ? 'Za co' : 'Od koho nebo za co'} value={title} maxLength={120} autoComplete="off" placeholder={receipt ? 'Třeba Albert' : expense ? 'Třeba Albert nebo nájem' : 'Třeba výplata'} onChange={(e) => setTitle(e.target.value)} />
      <CategoryPicker kind={kind} shared={shared} value={categoryId} onChange={setCategory} />
      {expense && !old && <ScopeField shared={shared} onChange={changeScope} />}
      {shared && <SplitField total={amount ?? 0} value={currentSplit} onChange={setSplit} />}
      <div className="nd-form__row">
        {/* Zaplacený společný výdaj se vrací mezi nezaplacené samostatnou akcí v detailu. */}
        {!(old && shared) && (
          <fieldset className="nd-fieldset">
            <legend className="nd-field__label">Stav</legend>
            <Segmented
              label="Stav"
              value={done ? 'done' : 'planned'}
              onChange={(v) => setDone(v === 'done')}
              options={[
                { value: 'done', label: expense ? 'Zaplaceno' : 'Přišlo' },
                { value: 'planned', label: expense ? 'Zaplatí se později' : 'Teprve přijde' },
              ]}
            />
          </fieldset>
        )}
        <FormField label={done ? 'Datum' : expense ? 'Splatnost' : 'Očekávané datum'} type="date" value={day} max={done ? todayISO() : undefined} onChange={(e) => setDay(e.target.value)} />
      </div>
      {done && !(old && shared && old.paid_by !== user.id) && !(old && shared) && <AccountField label={expense ? 'Zaplaceno z účtu' : 'Na účet'} value={account} onChange={setAccount} />}
      <SharingField shared={shared} value={sharing} onChange={setSharing} owner={old?.owner_id} />
      <details className="nd-more">
        <summary>Další údaje</summary>
        <div className="nd-form">
          {!old && (
            <FormField as="select" label="Druh záznamu" value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
              {TYPES[kind].filter((t) => !shared || t !== 'other').map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </FormField>
          )}
          <FormField label={expense ? 'Obchod nebo příjemce' : 'Plátce'} value={counterparty} maxLength={80} onChange={(e) => setCounterparty(e.target.value)} />
          <FormField as="textarea" label="Poznámka" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        </div>
      </details>
    </FormModal>
  );
}
