import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PurchaseItem } from '../api/shopping';
import { parseMoney, toInput } from '../lib/money';

/** Pole na cenu přímo v řádku. Uloží se po opuštění pole nebo Enterem. */
export function PriceInput({ value, label, onSave, placeholder = 'cena' }: { value: number | null; label: string; onSave: (v: number | null) => void; placeholder?: string }) {
  const [text, setText] = useState(toInput(value ?? undefined));
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setText(toInput(value ?? undefined));
  }, [value]);
  const bad = text.trim() !== '' && parseMoney(text) === null;
  return (
    <span className="nd-money nd-money--small">
      <input
        className="nd-money__input"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={bad || undefined}
        value={text}
        onFocus={(e) => {
          editing.current = true;
          e.target.select();
        }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={() => {
          editing.current = false;
          const next = text.trim() ? parseMoney(text) : null;
          if (bad) setText(toInput(value ?? undefined));
          else if (next !== value) onSave(next);
        }}
      />
      <span aria-hidden>Kč</span>
    </span>
  );
}

export function ShoppingRow({ item, owner, onToggle, onPrice, onOpen }: { item: PurchaseItem; owner?: string; onToggle: () => void; onPrice: (v: number | null) => void; onOpen: () => void }) {
  return (
    <li className={`nd-buy${item.bought ? ' nd-buy--done' : ''}`}>
      <button type="button" role="checkbox" aria-checked={item.bought} className="nd-buy__check" aria-label={`${item.name}: v košíku`} onClick={onToggle}>
        {item.bought && <Check size={18} aria-hidden />}
      </button>
      <button type="button" className="nd-buy__name" aria-label={`Upravit: ${item.name}`} onClick={onOpen}>
        <span>
          <strong>{item.name}</strong>
          {(item.quantity || owner) && <span>{[item.quantity, owner && `pro: ${owner}`].filter(Boolean).join(' · ')}</span>}
        </span>
        <ChevronRight size={15} aria-hidden />
      </button>
      <PriceInput value={item.price} label={`Cena: ${item.name}`} onSave={onPrice} />
    </li>
  );
}
