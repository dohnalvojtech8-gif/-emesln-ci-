import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CONDITIONS, ITEM_CATEGORIES, retireItem, saveItem, type Condition, type Item, type ItemCategory } from '../api/evidence';
import { uploadFile } from '../api/files';
import type { Sharing } from '../api/finance';
import { useCurrentUser, useHousehold } from '../auth/AuthContext';
import { FormField, Segmented } from '../components';
import { PhotoField } from '../files/PhotoField';
import { MoneyField, ScopeField, SharingField, sharingError } from '../finance/fields';
import { FormModal } from '../finance/FormModal';
import { useAction } from '../hooks/useAction';
import { todayISO } from '../lib/dates';
import { parseMoney, toInput } from '../lib/money';

/** Nepovinná částka: prázdná je v pořádku, neplatná ne. */
export const optionalMoney = (text: string): number | null | undefined => (text.trim() ? (parseMoney(text) ?? undefined) : null);

export function ItemForm({ edit, onClose }: { edit?: Item; onClose: () => void }) {
  const user = useCurrentUser();
  const household = useHousehold();
  const navigate = useNavigate();
  const { busy, run } = useAction();
  const [title, setTitle] = useState(edit?.title ?? '');
  const [category, setCategory] = useState<ItemCategory>((edit?.category as ItemCategory) ?? 'other');
  const [photo, setPhoto] = useState<File | null>(null);
  const [shared, setShared] = useState(edit ? edit.household_id !== null : true);
  const [sharing, setSharing] = useState<Sharing>({ visibility: edit?.visibility ?? 'shared', allowed: edit?.allowed_user_ids ?? [] });
  const [price, setPrice] = useState(toInput(edit?.price));
  const [boughtOn, setBoughtOn] = useState(edit?.bought_on ?? '');
  const [value, setValue] = useState(toInput(edit?.estimated_value));
  const [condition, setCondition] = useState<Condition>((edit?.condition as Condition) ?? 'good');
  const [place, setPlace] = useState(edit?.place ?? '');
  const [note, setNote] = useState(edit?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const paid = optionalMoney(price);
    const estimate = optionalMoney(value);
    if (!title.trim()) return setError('Napiš, co to je.');
    if (paid === undefined || paid === 0 || estimate === undefined) return setError('Cena nemá správný tvar.');
    const problem = sharingError(sharing, false);
    if (problem) return setError(problem);
    setError(null);
    let id = '';
    const ok = await run(async () => {
      id = await saveItem({ title, category, price: paid, boughtOn: boughtOn || null, estimatedValue: estimate, condition, place, note, householdId: shared ? household.id : null, sharing }, edit?.id);
      if (photo) await uploadFile(user.id, photo, { entity: 'item', id, kind: 'photo' });
    }, edit ? 'Změny jsou uložené.' : 'Věc je v evidenci.');
    if (!ok) return;
    onClose();
    if (!edit) navigate(`/evidence/majetek/${id}`);
  };

  return (
    <FormModal title={edit ? 'Upravit věc' : 'Nová věc'} submit={edit ? 'Uložit změny' : 'Uložit věc'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <FormField label="Co to je" value={title} maxLength={120} autoComplete="off" placeholder="Třeba pračka" onChange={(e) => setTitle(e.target.value)} />
      <fieldset className="nd-fieldset">
        <legend className="nd-field__label">Druh</legend>
        <div className="nd-chips">
          {(Object.keys(ITEM_CATEGORIES) as ItemCategory[]).map((c) => (
            <button key={c} type="button" className="nd-chip" aria-pressed={c === category} onClick={() => setCategory(c)}>
              {ITEM_CATEGORIES[c]}
            </button>
          ))}
        </div>
      </fieldset>
      {!edit && <PhotoField label="Fotka" value={photo} onChange={setPhoto} />}
      {!edit && (
        <ScopeField
          shared={shared}
          onChange={(next) => {
            setShared(next);
            setSharing({ visibility: next ? 'shared' : 'private', allowed: [] });
          }}
        />
      )}
      <SharingField shared={shared} value={sharing} onChange={setSharing} owner={edit?.owner_id} />
      <FormField label="Umístění" value={place} maxLength={120} autoComplete="off" placeholder="Třeba sklep" onChange={(e) => setPlace(e.target.value)} />
      <div className="nd-form__row">
        <FormField label="Pořizovací cena v Kč" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        <FormField label="Datum pořízení" type="date" value={boughtOn} max={todayISO()} onChange={(e) => setBoughtOn(e.target.value)} />
        <FormField label="Odhadovaná hodnota v Kč" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        <FormField as="select" label="Stav" value={condition} onChange={(e) => setCondition(e.target.value as Condition)}>
          {(Object.keys(CONDITIONS) as Condition[]).map((c) => (
            <option key={c} value={c}>
              {CONDITIONS[c]}
            </option>
          ))}
        </FormField>
      </div>
      <FormField as="textarea" label="Poznámka" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
    </FormModal>
  );
}

export function RetireForm({ item, onClose }: { item: Item; onClose: () => void }) {
  const { busy, run } = useAction();
  const [sold, setSold] = useState(true);
  const [day, setDay] = useState(todayISO());
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const amount = optionalMoney(price);
    if (!day || day > todayISO()) return setError('Zadej dnešní nebo dřívější datum.');
    if (sold && (amount === undefined || amount === 0)) return setError('Cena nemá správný tvar.');
    if (await run(() => retireItem(item.id, sold ? 'sold' : 'discarded', day, sold ? amount! : null), sold ? 'Prodej je zapsaný.' : 'Věc je vyřazená.')) onClose();
  };
  return (
    <FormModal title={item.title} submit={sold ? 'Zapsat prodej' : 'Vyřadit'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <Segmented
        label="Prodej nebo vyřazení"
        value={sold ? 'sold' : 'discarded'}
        onChange={(v) => setSold(v === 'sold')}
        options={[
          { value: 'sold', label: 'Prodáno' },
          { value: 'discarded', label: 'Vyřazeno' },
        ]}
      />
      {sold && <MoneyField label="Prodejní cena (nepovinné)" value={price} onChange={setPrice} hint="Jen do evidence. Příjem z prodeje zapiš ve Financích." />}
      <FormField label="Datum" type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} />
    </FormModal>
  );
}
