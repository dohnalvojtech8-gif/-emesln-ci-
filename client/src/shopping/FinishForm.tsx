import { Check, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCategories } from '../api/finance';
import { uploadFile } from '../api/files';
import { useMembers } from '../api/hooks';
import { finishPurchase, markAllBought, usePurchases, type PurchaseWithItems } from '../api/shopping';
import { useCurrentUser } from '../auth/AuthContext';
import { FormField, Switch } from '../components';
import { PhotoField } from '../files/PhotoField';
import { AccountField, CategoryPicker, MoneyField, SplitField } from '../finance/fields';
import { FormModal } from '../finance/FormModal';
import { useAction } from '../hooks/useAction';
import { todayISO } from '../lib/dates';
import { displayName } from '../lib/format';
import { formatMoney, parseMoney, toInput } from '../lib/money';
import { listSum, sameName, splitByOwner } from '../lib/shopping';
import { equalSplit, resolveSplit, type SplitState } from '../lib/split';

/** Dokončení nákupu: celková cena, kdo se skládá, kdo už peníze dal, a účtenka. */
export function FinishForm({ purchase, onClose }: { purchase: PurchaseWithItems; onClose: () => void }) {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const members = useMembers().data ?? [];
  const categories = useCategories().data ?? [];
  const history = usePurchases(1).data?.items ?? [];
  const { busy, run } = useAction();
  const shared = purchase.household_id !== null;
  const { items } = purchase;
  const nothingTicked = items.length > 0 && !items.some((i) => i.bought);

  const [totalText, setTotal] = useState(toInput(purchase.total ?? (listSum(items).sum || undefined)));
  const [everything, setEverything] = useState(nothingTicked);
  const [shop, setShop] = useState('');
  const [split, setSplit] = useState<SplitState | null>(null);
  const [paid, setPaid] = useState<string[]>([]);
  const [day, setDay] = useState(todayISO());
  const [category, setCategory] = useState<string | null | undefined>(undefined);
  const [account, setAccount] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const total = totalText.trim() ? parseMoney(totalText) : null;
  const ids = members.map((m) => m.id);
  const current = split ?? equalSplit(ids);
  const { shares, error: splitError } = shared && total ? resolveSplit(current, total) : { shares: [], error: null };
  const counted = everything ? items : items.filter((i) => i.bought);
  const byOwner = shared && total ? splitByOwner(counted, total, ids) : null;
  const shops = history.map((p) => p.shop).filter((s, i, all) => s && all.findIndex((x) => sameName(x, s)) === i).slice(0, 5);
  const categoryId = category === undefined ? (categories.find((c) => c.key === 'groceries')?.id ?? null) : category;

  const submit = async () => {
    if (totalText.trim() && !total) return setError('Celková cena nemá správný tvar.');
    if (!total && !counted.length) return setError('Zadej celkovou cenu.');
    if (!total && receipt) return setError('K účtence zadej i celkovou cenu.');
    if (!day || day > todayISO()) return setError('Zadej dnešní nebo dřívější datum.');
    if (splitError) return setError(splitError);
    setError(null);
    const ok = await run(async () => {
      if (everything) await markAllBought(purchase.id);
      const transaction = await finishPurchase(purchase.id, {
        total,
        day,
        shop: shop.trim(),
        shares,
        paid: shares.filter((s) => paid.includes(s.user_id)),
        categoryId,
        accountId: account,
        note,
      });
      if (receipt && transaction) await uploadFile(user.id, receipt, { entity: 'transaction', id: transaction, kind: 'receipt' });
    }, 'Nákup je zapsaný.');
    if (!ok) return;
    onClose();
    navigate(`/evidence/nakup/${purchase.id}`);
  };

  return (
    <FormModal title="Dokončit nákup" submit={total ? `Zapsat ${formatMoney(total)}` : 'Dokončit bez ceny'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <MoneyField label="Celkem podle účtenky" value={totalText} onChange={setTotal} />
      {nothingTicked && <Switch label="Koupeno všechno ze seznamu" text="Když vypneš, položky zůstanou na příště." checked={everything} onChange={setEverything} />}
      <FormField label="Obchod" value={shop} maxLength={80} autoComplete="off" placeholder="Třeba Albert" onChange={(e) => setShop(e.target.value)} />
      {!shop && shops.length > 0 && (
        <div className="nd-chips">
          {shops.map((s) => (
            <button key={s} type="button" className="nd-chip" onClick={() => setShop(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      {shared && total ? (
        <>
          <SplitField total={total} value={current} onChange={setSplit} />
          {byOwner && (
            <button type="button" className="nd-link" onClick={() => setSplit(byOwner)}>
              <UsersRound size={16} /> Rozdělit podle toho, komu věci patří
            </button>
          )}
          {shares.some((s) => s.user_id !== user.id) && (
            <fieldset className="nd-fieldset">
              <legend className="nd-field__label">Kdo ti už peníze dal</legend>
              <div className="nd-chips">
                {shares
                  .filter((s) => s.user_id !== user.id)
                  .map((s) => {
                    const m = members.find((x) => x.id === s.user_id);
                    const on = paid.includes(s.user_id);
                    return (
                      <button key={s.user_id} type="button" className="nd-chip" aria-pressed={on} onClick={() => setPaid(on ? paid.filter((id) => id !== s.user_id) : [...paid, s.user_id])}>
                        {on && <Check size={15} aria-hidden />}
                        {m && displayName(m)} {formatMoney(s.amount)}
                      </button>
                    );
                  })}
              </div>
              <p className="nd-field__hint">Ostatním se jejich díl ukáže jako nezaplacený.</p>
            </fieldset>
          )}
        </>
      ) : null}
      <PhotoField label="Účtenka" value={receipt} onChange={setReceipt} />
      <details className="nd-more">
        <summary>Další údaje</summary>
        <div className="nd-form">
          <FormField label="Datum" type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} />
          <CategoryPicker kind="expense" shared={shared} value={categoryId} onChange={setCategory} />
          <AccountField label="Zaplaceno z účtu" value={account} onChange={setAccount} />
          <FormField label="Poznámka" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        </div>
      </details>
    </FormModal>
  );
}
