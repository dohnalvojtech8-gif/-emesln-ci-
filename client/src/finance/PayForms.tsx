import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { cancelTransaction, contribute, payPersonal, payShared, refundShared, savePersonal, useMyShares, type ShareStatus, type Transaction } from '../api/finance';
import type { Member } from '../api/types';
import { useCurrentUser } from '../auth/AuthContext';
import { EmptyState, ErrorState, FormField, LoadingState, Modal } from '../components';
import { useAction } from '../hooks/useAction';
import { dueLabel, todayISO } from '../lib/dates';
import { displayName } from '../lib/format';
import { formatMoney, parseMoney, toInput } from '../lib/money';
import { AccountField, MoneyField } from './fields';
import { FormModal } from './FormModal';

const useDay = () => useState(todayISO());

/** Příspěvek na podíl: vlastní, nebo zapsaný za jiného člena. */
export function ContributeForm({ share, member, onClose }: { share: ShareStatus; member?: Member; onClose: () => void }) {
  const user = useCurrentUser();
  const own = share.user_id === user.id;
  const left = share.amount - share.paid;
  const [amount, setAmount] = useState(toInput(left));
  const [day, setDay] = useDay();
  const [account, setAccount] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const submit = async () => {
    const value = parseMoney(amount);
    if (!value) return setError('Zadej částku větší než nula.');
    if (value > left) return setError(`Zbývá zaplatit jen ${formatMoney(left)}.`);
    setError(null);
    if (await run(() => contribute(share.transaction_id, value, day, share.user_id, own ? account : null), value === left ? 'Podíl je zaplacený.' : 'Příspěvek je zapsaný.')) onClose();
  };
  return (
    <FormModal title={own ? 'Zaplatit podíl' : `Příspěvek: ${member ? displayName(member) : 'člen'}`} submit="Zapsat příspěvek" error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <p className="nd-lead">
        <strong>{share.title}</strong>
        <span>
          Podíl {formatMoney(share.amount)}
          {share.paid > 0 && `, už zaplaceno ${formatMoney(share.paid)}`}
        </span>
      </p>
      <MoneyField label="Kolik" value={amount} onChange={setAmount} hint={`Zbývá ${formatMoney(left)}`} />
      <FormField label="Datum" type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} />
      {own && <AccountField label="Z účtu" value={account} onChange={setAccount} />}
    </FormModal>
  );
}

/** Rychlá akce „Zaplatit podíl“: nejdřív výběr, když je podílů víc. */
export function PayShareForm({ onClose }: { onClose: () => void }) {
  const user = useCurrentUser();
  const shares = useMyShares(user.id);
  const [picked, setPicked] = useState<ShareStatus | null>(null);
  const only = shares.data?.length === 1 ? shares.data[0]! : null;
  const share = picked ?? only;
  if (share) return <ContributeForm share={share} onClose={onClose} />;
  return (
    <Modal open title="Zaplatit podíl" onClose={onClose}>
      {shares.isPending && <LoadingState rows={3} />}
      {shares.isError && <ErrorState error={shares.error} onRetry={() => void shares.refetch()} />}
      {shares.data?.length === 0 && <EmptyState icon={<CheckCircle2 size={20} />} title="Všechno máš zaplacené" text="Žádný tvůj podíl teď nečeká na zaplacení." />}
      <ul className="nd-rows">
        {shares.data?.map((s) => (
          <li key={s.transaction_id}>
            <button type="button" className="nd-row nd-row--button" onClick={() => setPicked(s)}>
              <span className="nd-row__text">
                <strong>{s.title}</strong>
                <span className={s.status === 'overdue' ? 'nd-danger' : undefined}>{s.due_on ? dueLabel(s.due_on) : 'Bez splatnosti'}</span>
              </span>
              <strong>{formatMoney(s.amount - s.paid)}</strong>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** Skutečná úhrada celé platby nebo faktury. */
export function PayBillForm({ transaction, ownShareLeft = 0, onClose }: { transaction: Transaction; ownShareLeft?: number; onClose: () => void }) {
  const shared = transaction.household_id !== null;
  const income = transaction.bucket === 'income';
  const [day, setDay] = useDay();
  const [account, setAccount] = useState<string | null>(transaction.account_id);
  const [cover, setCover] = useState(true);
  const { busy, run } = useAction();
  const submit = async () => {
    const pay = () => (shared ? payShared(transaction.id, day, account, cover) : payPersonal(transaction.id, day, account));
    if (await run(pay, income ? 'Příjem je zapsaný.' : 'Platba je zapsaná jako zaplacená.')) onClose();
  };
  return (
    <FormModal title={income ? 'Peníze přišly' : 'Zaplaceno'} submit={income ? 'Potvrdit příjem' : 'Potvrdit zaplacení'} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <p className="nd-lead">
        <strong>{transaction.title}</strong>
        <span>{formatMoney(transaction.amount)}</span>
      </p>
      {shared && <p className="nd-muted nd-small">Zapíšeš, že celá částka šla od tebe. Ostatní pak dluží svůj podíl tobě.</p>}
      <FormField label="Datum" type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} />
      <AccountField label={income ? 'Na účet' : 'Zaplaceno z účtu'} value={account} onChange={setAccount} />
      {shared && ownShareLeft > 0 && (
        <label className="nd-check">
          <input type="checkbox" checked={cover} onChange={(e) => setCover(e.target.checked)} />
          Tím je zaplacený i můj podíl {formatMoney(ownShareLeft)}
        </label>
      )}
    </FormModal>
  );
}

/** Storno místo mazání. Původní záznam zůstane v historii. */
export function CancelForm({ transaction, onClose }: { transaction: Transaction; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const { busy, run } = useAction();
  const submit = async () => {
    if (await run(() => cancelTransaction(transaction.id, reason), 'Záznam je stornovaný.')) onClose();
  };
  return (
    <FormModal title="Stornovat záznam" submit="Stornovat" danger busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <p className="nd-lead">
        <strong>{transaction.title}</strong>
        <span>{formatMoney(transaction.amount)}</span>
      </p>
      <p className="nd-muted nd-small">
        Záznam zůstane v historii, jen se přestane počítat. {transaction.household_id && transaction.type !== 'contribution' && 'Stornují se i příspěvky členů. '}Vrátit storno nejde.
      </p>
      <FormField label="Důvod (nepovinné)" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
    </FormModal>
  );
}

/** Vratka k výdaji nebo splátka dluhu. */
export function ChildForm({ parent, left, onClose }: { parent: Transaction; left: number; onClose: () => void }) {
  const refund = parent.bucket === 'expense';
  const [amount, setAmount] = useState(refund ? '' : toInput(left));
  const [day, setDay] = useDay();
  const [account, setAccount] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const submit = async () => {
    const value = parseMoney(amount);
    if (!value) return setError('Zadej částku větší než nula.');
    if (value > left) return setError(`Nejvýš ${formatMoney(left)}.`);
    setError(null);
    const save = () =>
      parent.household_id
        ? refundShared(parent.id, value, day, note, account)
        : savePersonal({
            type: refund ? 'refund' : 'installment',
            title: parent.title,
            amount: value,
            day,
            done: true,
            categoryId: refund ? parent.category_id : null,
            accountId: account,
            parentId: parent.id,
            note,
            counterparty: parent.counterparty,
            sharing: { visibility: parent.visibility, allowed: parent.allowed_user_ids },
          });
    if (await run(save, refund ? 'Vratka je zapsaná.' : 'Splátka je zapsaná.')) onClose();
  };
  return (
    <FormModal title={refund ? 'Vrácené peníze' : 'Zapsat splátku'} submit={refund ? 'Zapsat vratku' : 'Zapsat splátku'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <p className="nd-lead">
        <strong>{parent.title}</strong>
        <span>{refund ? `Výdaj ${formatMoney(parent.amount)}` : `Zbývá ${formatMoney(left)}`}</span>
      </p>
      <MoneyField label={refund ? 'Kolik se vrátilo' : 'Kolik'} value={amount} onChange={setAmount} />
      {refund && parent.household_id && <p className="nd-muted nd-small">Podíly členů se vratkou nemění. Když mají zaplatit méně, místo vratky sniž částku výdaje.</p>}
      <FormField label="Datum" type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} />
      <AccountField value={account} onChange={setAccount} />
      <FormField label="Poznámka" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
    </FormModal>
  );
}
