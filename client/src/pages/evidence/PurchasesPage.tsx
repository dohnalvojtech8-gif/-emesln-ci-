import { ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMemberName } from '../../api/hooks';
import { usePurchases } from '../../api/shopping';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { countLabel, formatDay } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { rangeLabel } from '../../lib/period';

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export function PurchasesPage() {
  const [pages, setPages] = useState(1);
  const [params, setParams] = useSearchParams();
  // Z přehledu přichází výběr jednoho obchodu v daném období.
  const range = { from: params.get('od') ?? '', to: params.get('do') ?? '' };
  const filter = params.has('obchod') && isDay(range.from) && isDay(range.to) ? { ...range, shop: params.get('obchod')!, shared: params.get('kdo') === 'domacnost' } : null;
  const list = usePurchases(pages, filter);
  const nameOf = useMemberName();
  const items = list.data?.items ?? [];
  const open = (
    <Link to="/nakup" className="nd-btn nd-btn--primary">
      <ShoppingCart size={16} aria-hidden /> Nákupní seznam
    </Link>
  );
  return (
    <Card title="Minulé nákupy" actions={items.length > 0 && open}>
      {filter && (
        <div className="nd-chips">
          <button type="button" className="nd-chip" aria-pressed onClick={() => setParams({})}>
            {filter.shop || 'Obchod neuvedený'}, {rangeLabel('vlastni', range)} ×
          </button>
        </div>
      )}
      {list.isPending && <LoadingState rows={5} />}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.data && !items.length && <EmptyState icon={<ShoppingCart size={20} />} title="Zatím žádný nákup" text="Dokončené nákupy se tu ukládají i s účtenkami." action={open} />}
      <ul className="nd-rows">
        {items.map((p) => (
          <li key={p.id}>
            <Link to={`/evidence/nakup/${p.id}`} className={`nd-row${p.status === 'cancelled' ? ' nd-row--cancelled' : ''}`}>
              <span className="nd-row__icon" aria-hidden>
                <ShoppingCart size={17} />
              </span>
              <span className="nd-row__text">
                <strong>{p.shop || p.title}</strong>
                <span>
                  {[p.bought_on && formatDay(p.bought_on), p.items.length > 0 && countLabel(p.items.length, 'položka', 'položky', 'položek'), p.household_id ? nameOf(p.bought_by) : 'Jen můj', p.status === 'cancelled' && 'zrušeno'].filter(Boolean).join(' · ')}
                </span>
              </span>
              {p.total !== null && <strong className="nd-row__amount">{formatMoney(p.total)}</strong>}
            </Link>
          </li>
        ))}
      </ul>
      {list.data && list.data.total > items.length && (
        <Button loading={list.isFetching} onClick={() => setPages((n) => n + 1)}>
          Starší nákupy
        </Button>
      )}
    </Card>
  );
}
