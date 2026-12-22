import { Package, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ITEM_CATEGORIES, useItems, type ItemCategory } from '../../api/evidence';
import { Button, Card, EmptyState, ErrorState, LoadingState, Pill } from '../../components';
import { ITEM_ICONS } from '../../evidence/icons';
import { PhotoCard } from '../../evidence/PhotoCard';
import { useOpenAction } from '../../finance/actions';
import { useMore } from '../../hooks/useMore';
import { countLabel } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function ItemsPage() {
  const open = useOpenAction();
  const items = useItems();
  const [text, setText] = useState('');
  const [params, setParams] = useSearchParams();
  const category = (Object.keys(ITEM_CATEGORIES) as ItemCategory[]).find((c) => c === params.get('druh')) ?? null;
  const [gone, setGone] = useState(false);
  const all = items.data ?? [];
  const used = (Object.keys(ITEM_CATEGORIES) as ItemCategory[]).filter((c) => all.some((i) => i.category === c));
  const shown = all.filter((i) => (gone ? i.status !== 'owned' : i.status === 'owned') && (!category || i.category === category) && plain(`${i.title} ${i.place}`).includes(plain(text.trim())));
  const [visible, more] = useMore(shown);
  const value = shown.reduce((a, i) => a + (i.estimated_value ?? i.price ?? 0), 0);
  const add = (
    <Button variant="primary" icon={<Plus size={16} />} onClick={() => open({ kind: 'item' })}>
      Přidat věc
    </Button>
  );
  if (items.isPending) return <LoadingState rows={5} />;
  if (items.isError) return <ErrorState error={items.error} onRetry={() => void items.refetch()} />;
  if (!all.length)
    return (
      <Card>
        <EmptyState icon={<Package size={20} />} title="Evidence je prázdná" text="Zapiš si pračku, auto nebo nářadí i s fotkou, cenou a zárukou." action={add} />
      </Card>
    );
  return (
    <>
      <div className="nd-toolbar">
        <label className="nd-search">
          <Search size={16} aria-hidden />
          <input type="search" aria-label="Hledat v majetku" placeholder="Hledat" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {add}
      </div>
      <div className="nd-chips">
        {(used.length > 1 || category) &&
          used.map((c) => (
            <button key={c} type="button" className="nd-chip" aria-pressed={c === category} onClick={() => setParams(c === category ? {} : { druh: c }, { replace: true })}>
              {ITEM_CATEGORIES[c]}
            </button>
          ))}
        {all.some((i) => i.status !== 'owned') && (
          <button type="button" className="nd-chip nd-chip--quiet" aria-pressed={gone} onClick={() => setGone(!gone)}>
            Prodané a vyřazené
          </button>
        )}
      </div>
      <p className="nd-muted nd-small">
        {countLabel(shown.length, 'věc', 'věci', 'věcí')}
        {value > 0 && !gone && `, hodnota asi ${formatMoney(value)}`}
      </p>
      <div className="nd-goals">
        {visible.map((i) => (
          <PhotoCard
            key={i.id}
            to={`/evidence/majetek/${i.id}`}
            url={i.photo?.url}
            icon={ITEM_ICONS[i.category as ItemCategory]}
            title={i.title}
            badge={i.status !== 'owned' ? <Pill tone="danger">{i.status === 'sold' ? 'Prodáno' : 'Vyřazeno'}</Pill> : i.household_id ? <Pill tone="violet">Společné</Pill> : <Pill tone="blue">Osobní</Pill>}
          >
            <span className="nd-muted nd-small">{[ITEM_CATEGORIES[i.category as ItemCategory], i.place].filter(Boolean).join(' · ')}</span>
            {(i.estimated_value ?? i.price) !== null && <span className="nd-goal__sum">{formatMoney((i.estimated_value ?? i.price)!)}</span>}
          </PhotoCard>
        ))}
      </div>
      {more}
    </>
  );
}
