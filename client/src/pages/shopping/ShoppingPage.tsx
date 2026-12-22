import { Camera, History, Mic, Plus, ShoppingCart, Sparkles } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMemberName } from '../../api/hooks';
import { useListActions, useShoppingList, useSuggestions, type PurchaseItem, type Suggestion } from '../../api/shopping';
import { useCurrentUser } from '../../auth/AuthContext';
import { ShareToChat } from '../../chat/ShareToChat';
import { Button, Card, EmptyState, ErrorState, IconButton, LoadingState, Segmented } from '../../components';
import { useToast } from '../../hooks/useToast';
import { countLabel, diffDays, todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { listSum, parseProducts, productText, type ParsedProduct } from '../../lib/shopping';
import { FinishForm } from '../../shopping/FinishForm';
import { ItemSheet } from '../../shopping/ItemSheet';
import { PriceInput, ShoppingRow } from '../../shopping/ItemRow';
import { PhotoSheet } from '../../shopping/PhotoSheet';
import { VoiceSheet } from '../../shopping/VoiceSheet';

const days = (n: number) => countLabel(n, 'den', 'dny', 'dní');
/** Proč se produkt nabízí. Jen podle skutečné historie nákupů domácnosti. */
export function reason(s: Suggestion, today = todayISO()): string {
  const ago = diffDays(s.last_on, today);
  const last = ago === 0 ? 'naposledy dnes' : ago === 1 ? 'naposledy včera' : `naposledy před ${ago} dny`;
  if (s.every_days === null) return last;
  return s.every_days === 1 ? `každý den, ${last}` : `zhruba po ${days(s.every_days).replace('dny', 'dnech').replace('dní', 'dnech')}, ${last}`;
}

export function ShoppingPage() {
  const user = useCurrentUser();
  const nameOf = useMemberName();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const shared = params.get('seznam') !== 'muj';
  const list = useShoppingList(shared);
  const suggestions = useSuggestions(shared).data ?? [];
  const actions = useListActions(shared);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<PurchaseItem | null>(null);
  const [voice, setVoice] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [finishing, setFinishing] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const add = (products: ParsedProduct[]) => {
    void actions.add(products);
    if (products.length === 1) toast(`Na seznamu: ${products[0]!.name}`, 'success');
    else toast(`Na seznam přibylo: ${products.length}`, 'success');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const products = parseProducts(text);
    if (!products.length) return;
    void actions.add(products);
    setText('');
    field.current?.focus();
  };

  const purchase = list.data;
  const items = purchase?.items ?? [];
  const waiting = items.filter((i) => !i.bought);
  const inCart = items.filter((i) => i.bought);
  const sum = listSum(items);
  const total = purchase?.total ?? sum.sum;
  const row = (i: PurchaseItem) => (
    <ShoppingRow
      key={i.id}
      item={i}
      owner={i.for_user_id ? nameOf(i.for_user_id) : undefined}
      onToggle={() => void actions.update(i.id, { bought: !i.bought })}
      onPrice={(price) => void actions.update(i.id, { price })}
      onOpen={() => setEditing(i)}
    />
  );

  return (
    <div className="nd-page nd-shopping">
      <div className="nd-toolbar">
        <Segmented
          label="Který seznam"
          value={shared ? 'spolecny' : 'muj'}
          onChange={(v) => setParams(v === 'muj' ? { seznam: 'muj' } : {}, { replace: true })}
          options={[
            { value: 'spolecny', label: 'Společný' },
            { value: 'muj', label: 'Jen můj' },
          ]}
        />
        <Link to="/evidence" className="nd-link">
          <History size={16} /> Minulé nákupy
        </Link>
      </div>

      <form className="nd-quickadd" onSubmit={submit}>
        <input ref={field} className="nd-field__control" aria-label="Přidat produkt" placeholder="Přidat, třeba máslo 55" autoComplete="off" enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} />
        {text.trim() ? (
          <Button type="submit" variant="primary" icon={<Plus size={18} />}>
            Přidat
          </Button>
        ) : (
          <>
            {user.settings.shoppingPhoto && <IconButton label="Přidat fotkou" icon={<Camera size={20} />} onClick={() => camera.current?.click()} />}
            {user.settings.shoppingVoice && <IconButton label="Přidat hlasem" icon={<Mic size={20} />} onClick={() => setVoice(true)} />}
          </>
        )}
        <input
          ref={camera}
          type="file"
          hidden
          accept="image/*"
          capture="environment"
          aria-label="Vyfotit produkt"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) setPhoto(file);
          }}
        />
      </form>

      {suggestions.length > 0 && (
        <section aria-label="Návrhy" className="nd-suggest">
          <h2 className="nd-suggest__title">
            <Sparkles size={15} aria-hidden /> Možná dochází
          </h2>
          <div className="nd-suggest__list">
            {suggestions.slice(0, 10).map((s) => (
              <button key={s.name} type="button" className={s.due ? 'nd-suggest__due' : undefined} onClick={() => void actions.add([{ name: s.name, quantity: '', price: s.price }])}>
                <Plus size={15} aria-hidden />
                <span>
                  <strong>{s.name}</strong>
                  <span>{reason(s)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {list.isPending && <LoadingState rows={5} />}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {purchase && !items.length && (
        <Card>
          <EmptyState icon={<ShoppingCart size={20} />} title="Seznam je prázdný" text={shared ? 'Co přidáš, uvidí hned celá domácnost.' : 'Tenhle seznam vidíš jen ty.'} />
        </Card>
      )}
      {waiting.length > 0 && (
        <Card title="Koupit" actions={<span className="nd-muted nd-small">{countLabel(waiting.length, 'položka', 'položky', 'položek')}</span>}>
          <ul className="nd-buys">{waiting.map(row)}</ul>
          <ShareToChat body={`Koupit:\n${waiting.map((i) => `• ${productText({ ...i, price: null })}`).join('\n')}`} record={shared ? { link: '/nakup', title: 'Nákupní seznam' } : undefined} />
        </Card>
      )}
      {inCart.length > 0 && (
        <Card title="V košíku" actions={<span className="nd-muted nd-small">{formatMoney(sum.sum)}</span>}>
          <ul className="nd-buys">{inCart.map(row)}</ul>
        </Card>
      )}

      {purchase && (
        <div className="nd-checkout">
          <div className="nd-checkout__total">
            <span>
              {purchase.total !== null ? 'Celkem zadáno' : 'Celkem'}
              {purchase.total !== null && (
                <button type="button" className="nd-link" onClick={() => void actions.setTotal(purchase.id, null)}>
                  počítat z cen
                </button>
              )}
            </span>
            <PriceInput value={total || null} label="Celková cena nákupu" placeholder="0" onSave={(v) => void actions.setTotal(purchase.id, v === sum.sum ? null : v)} />
          </div>
          <Button variant="primary" disabled={!items.length && !purchase.total} onClick={() => setFinishing(true)}>
            Dokončit nákup
          </Button>
        </div>
      )}

      {editing && <ItemSheet item={editing} shared={shared} actions={actions} onClose={() => setEditing(null)} />}
      {voice && (
        <VoiceSheet
          onAdd={(products) => {
            add(products);
            setVoice(false);
          }}
          onClose={() => setVoice(false)}
        />
      )}
      {photo && (
        <PhotoSheet
          file={photo}
          suggestions={suggestions.map((s) => s.name)}
          onAdd={(product) => {
            add([product]);
            setPhoto(null);
          }}
          onClose={() => setPhoto(null)}
        />
      )}
      {finishing && purchase && <FinishForm purchase={purchase} onClose={() => setFinishing(false)} />}
    </div>
  );
}
