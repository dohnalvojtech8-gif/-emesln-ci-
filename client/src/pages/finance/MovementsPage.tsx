import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TYPE_LABELS, useCategories, useHomeTiles, useMonthTransactions, type Transaction } from '../../api/finance';
import { useMemberName } from '../../api/hooks';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Card, EmptyState, ErrorState, IconButton, LoadingState, Segmented } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { TransactionRow } from '../../finance/TransactionRow';
import { dueLabel, formatDay, formatMonthOf, monthStart, todayISO } from '../../lib/dates';
import { householdSummary, inTile, isHousehold, isMine, mySummary } from '../../lib/finance';
import { formatMoney } from '../../lib/money';

type View = 'moje' | 'domacnost' | 'ostatni';
type Kind = 'vse' | 'vydaje' | 'prijmy';

export function MovementsPage() {
  const user = useCurrentUser();
  const nameOf = useMemberName();
  const open = useOpenAction();
  const [params, setParams] = useSearchParams();
  const month = /^\d{4}-\d{2}$/.test(params.get('mesic') ?? '') ? `${params.get('mesic')}-01` : monthStart(todayISO());
  const view = (['moje', 'domacnost', 'ostatni'] as const).find((v) => v === params.get('pohled')) ?? 'moje';
  const tileId = params.get('dlazdice');
  const [kind, setKind] = useState<Kind>('vse');
  const [search, setSearch] = useState('');

  const query = useMonthTransactions(month, monthStart(month, 1));
  const categories = useCategories().data ?? [];
  const tiles = useHomeTiles(month).data ?? [];
  const tile = tiles.find((t) => t.id === tileId);
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) v === null ? next.delete(k) : next.set(k, v);
    setParams(next, { replace: true });
  };

  const all = query.data ?? [];
  const others = all.filter((t) => t.household_id === null && t.owner_id !== user.id);
  const inView = view === 'moje' ? all.filter((t) => isMine(t, user.id)) : view === 'domacnost' ? all.filter(isHousehold) : others;
  const needle = search.trim().toLowerCase();
  const rows = inView.filter(
    (t) =>
      (kind === 'vse' || (kind === 'prijmy' ? t.bucket === 'income' : ['expense', 'contribution', 'refund'].includes(t.bucket ?? ''))) &&
      (!tile || (t.bucket !== 'none' && inTile(tile, tiles, t.category_id))) &&
      (!needle || `${t.title} ${t.counterparty} ${t.note} ${byId.get(t.category_id ?? '')?.name ?? ''}`.toLowerCase().includes(needle)),
  );
  const days = new Map<string, Transaction[]>();
  for (const t of rows) days.set(t.day!, [...(days.get(t.day!) ?? []), t]);

  const detail = (t: Transaction) => {
    const parts = [byId.get(t.category_id ?? '')?.name ?? (['income', 'expense', 'contribution'].includes(t.type) ? null : TYPE_LABELS[t.type])];
    if (t.status === 'cancelled') parts.push('Stornováno');
    else if (t.status === 'planned') parts.push(t.bucket === 'income' ? 'Teprve přijde' : dueLabel(t.due_on!));
    else if (view === 'domacnost') parts.push(t.paid_by ? `Úhrada: ${nameOf(t.paid_by)}` : null);
    if (view === 'ostatni') parts.push(nameOf(t.owner_id));
    return parts.filter(Boolean).join(' · ');
  };

  const mine = mySummary(all, user.id);
  const house = householdSummary(all);
  const stats =
    view === 'moje'
      ? [
          { label: 'Příjmy', value: mine.income, tone: 'nd-success' },
          { label: 'Výdaje', value: mine.expense, tone: '' },
          { label: 'Zůstává', value: mine.balance, tone: mine.balance < 0 ? 'nd-danger' : '' },
        ]
      : view === 'domacnost'
        ? [
            { label: 'Zaplaceno', value: house.paid, tone: '' },
            { label: 'Čeká na zaplacení', value: house.waiting, tone: house.waiting ? 'nd-warning' : '' },
          ]
        : [];

  return (
    <>
      <div className="nd-toolbar">
        <div className="nd-month">
          <IconButton variant="ghost" label="Předchozí měsíc" icon={<ChevronLeft size={18} />} onClick={() => set({ mesic: monthStart(month, -1).slice(0, 7) })} />
          <strong>{formatMonthOf(month)}</strong>
          <IconButton variant="ghost" label="Další měsíc" icon={<ChevronRight size={18} />} onClick={() => set({ mesic: monthStart(month, 1).slice(0, 7) })} />
        </div>
        <Segmented<View>
          label="Čí pohyby"
          value={view}
          onChange={(v) => set({ pohled: v === 'moje' ? null : v, dlazdice: null })}
          options={[
            { value: 'moje', label: 'Moje' },
            { value: 'domacnost', label: 'Domácnost' },
            ...(others.length || view === 'ostatni' ? [{ value: 'ostatni' as const, label: 'Sdílené se mnou' }] : []),
          ]}
        />
        <Button className="nd-only-desktop" variant="primary" icon={<Plus size={16} />} onClick={() => open({ kind: 'expense' })}>
          Nový výdaj
        </Button>
      </div>
      {stats.length > 0 && (
        <dl className="nd-stats">
          {stats.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd className={s.tone}>{query.data ? formatMoney(s.value) : '…'}</dd>
            </div>
          ))}
        </dl>
      )}
      <Card>
        <div className="nd-toolbar">
          <label className="nd-search">
            <Search size={16} aria-hidden />
            <input type="search" placeholder="Hledat" aria-label="Hledat v pohybech" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          {view !== 'domacnost' && (
            <Segmented<Kind>
              label="Druh pohybů"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'vse', label: 'Vše' },
                { value: 'vydaje', label: 'Výdaje' },
                { value: 'prijmy', label: 'Příjmy' },
              ]}
            />
          )}
          {tile && (
            <button type="button" className="nd-chip" aria-pressed onClick={() => set({ dlazdice: null })}>
              Jen {tile.name} ×
            </button>
          )}
        </div>
        {query.isPending && <LoadingState rows={6} />}
        {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
        {query.data && !rows.length && (
          <EmptyState title={inView.length ? 'Nic neodpovídá hledání' : 'V tomto měsíci zatím nic není'} text={inView.length ? undefined : 'Zapiš první výdaj nebo příjem.'} action={inView.length ? undefined : <Button onClick={() => open({ kind: 'expense' })}>Nový výdaj</Button>} />
        )}
        {[...days].map(([day, list]) => (
          <section key={day} aria-label={formatDay(day)}>
            <h3 className="nd-day">{formatDay(day)}</h3>
            <ul className="nd-rows">
              {list.map((t) => (
                <TransactionRow key={t.id} transaction={t} category={byId.get(t.category_id ?? '')} detail={detail(t)} />
              ))}
            </ul>
          </section>
        ))}
      </Card>
    </>
  );
}
