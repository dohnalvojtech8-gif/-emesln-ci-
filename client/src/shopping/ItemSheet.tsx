import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMembers } from '../api/hooks';
import type { PurchaseItem, useListActions } from '../api/shopping';
import { Button, FormField, ProfileAvatar } from '../components';
import { MoneyField } from '../finance/fields';
import { FormModal } from '../finance/FormModal';
import { displayName } from '../lib/format';
import { parseMoney, toInput } from '../lib/money';

/** Podrobnosti položky: název, množství, cena a komu věc patří. */
export function ItemSheet({ item, shared, actions, onClose }: { item: PurchaseItem; shared: boolean; actions: ReturnType<typeof useListActions>; onClose: () => void }) {
  const members = useMembers().data ?? [];
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [price, setPrice] = useState(toInput(item.price ?? undefined));
  const [forUser, setForUser] = useState(item.for_user_id);
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const amount = price.trim() ? parseMoney(price) : null;
    if (!name.trim()) return setError('Napiš název.');
    if (price.trim() && amount === null) return setError('Cena nemá správný tvar.');
    void actions.update(item.id, { name: name.trim(), quantity: quantity.trim(), price: amount, for_user_id: forUser });
    onClose();
  };
  return (
    <FormModal title="Upravit položku" submit="Uložit" error={error} busy={false} onSubmit={submit} onClose={onClose}>
      <FormField label="Název" value={name} maxLength={80} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      <FormField label="Množství" value={quantity} maxLength={20} autoComplete="off" placeholder="Třeba 2 ks" onChange={(e) => setQuantity(e.target.value)} />
      <MoneyField label="Cena" value={price} onChange={setPrice} />
      {shared && members.length > 1 && (
        <fieldset className="nd-fieldset">
          <legend className="nd-field__label">Pro koho</legend>
          <div className="nd-chips">
            <button type="button" className="nd-chip" aria-pressed={forUser === null} onClick={() => setForUser(null)}>
              Pro všechny
            </button>
            {members.map((m) => (
              <button key={m.id} type="button" className="nd-chip" aria-pressed={forUser === m.id} onClick={() => setForUser(m.id)}>
                <ProfileAvatar person={m} size={22} />
                {displayName(m)}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <Button
        variant="danger"
        icon={<Trash2 size={16} />}
        onClick={() => {
          void actions.remove(item.id);
          onClose();
        }}
      >
        Odebrat ze seznamu
      </Button>
    </FormModal>
  );
}
