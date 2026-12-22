import { ChartColumn, Lock } from 'lucide-react';
import { useCategories } from '../../api/finance';
import { useMemberReport } from '../../api/reports';
import type { MemberProfile } from '../../api/types';
import { Bars } from '../../charts/Bars';
import { Columns } from '../../charts/Columns';
import { Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { formatMonthOf, monthStart, shortMonth, todayISO } from '../../lib/dates';
import { displayName } from '../../lib/format';
import { categoryIcon } from '../../lib/icons';
import { rangeOf, stepRange } from '../../lib/period';
import { recordsLink } from '../../lib/recordsLink';
import { Kpi } from './Kpi';

/** Osobní statistiky na profilu. Ostatní vidí jen součty, a jen když jim člen zpřístupnil část Finance. */
export function MemberStats({ member }: { member: Pick<MemberProfile, 'id' | 'isSelf' | 'firstName' | 'nickname'> }) {
  const today = todayISO();
  const month = rangeOf('mesic', today);
  const half = { from: monthStart(today, -5), to: month.to };
  const now = useMemberReport(member.id, month, 'month');
  const trend = useMemberReport(member.id, half, 'month');
  const byId = new Map((useCategories().data ?? []).map((c) => [c.id, c]));
  const title = `Osobní statistiky, ${formatMonthOf(today).toLowerCase()}`;

  if (now.isPending || trend.isPending) return <Card title={title}><LoadingState rows={4} /></Card>;
  if (now.isError || trend.isError) return <Card title={title}><ErrorState error={now.error ?? trend.error} onRetry={() => void Promise.all([now.refetch(), trend.refetch()])} /></Card>;
  if (!now.data || !trend.data)
    return (
      <Card title="Osobní statistiky" icon={<ChartColumn size={18} />}>
        <EmptyState icon={<Lock size={20} />} title="Soukromé" text={`${displayName(member)} svoje finance nesdílí.`} />
      </Card>
    );
  const t = now.data.totals;
  // Cizí čísla nemají odkaz na záznamy, protože ty zůstávají soukromé.
  const to = (range: { from: string; to: string }, more = {}, name?: string) => (member.isSelf ? recordsLink({ scope: 'mine', range, ...more }, name) : undefined);
  return (
    <Card title={title} icon={<ChartColumn size={18} />} detailTo={member.isSelf ? '/prehledy' : undefined} detailLabel="Celý přehled">
      <div className="nd-kpis">
        <Kpi label="Příjmy" value={t.income} to={to(month, { side: 'income', status: 'done' }, 'Příjmy')} />
        <Kpi label="Výdaje" value={t.expense} to={to(month, { side: 'expense', status: 'done' }, 'Výdaje')} />
        <Kpi label="Rozdíl" value={t.income - t.expense} sign to={to(month, { status: 'done' }, 'Příjmy a výdaje')} />
      </div>
      {trend.data.series.some((p) => p.income || p.expense) && (
        <Columns
          label="Měsíční vývoj"
          series={[
            { label: 'Příjmy', color: 'income' },
            { label: 'Výdaje', color: 'expense' },
          ]}
          points={trend.data.series.map((p) => ({
            key: p.day,
            short: shortMonth(p.day),
            title: formatMonthOf(p.day),
            values: [p.income, p.expense],
            to: to(stepRange(p.day, 'month', half), { status: 'done' }, formatMonthOf(p.day)),
          }))}
          total={{ title: 'Posledních 6 měsíců', to: to(half, { status: 'done' }, 'Posledních 6 měsíců') }}
        />
      )}
      {now.data.categories.length > 0 && (
        <>
          <h3 className="nd-subtitle">Největší výdaje</h3>
          <Bars
            first={3}
            rows={now.data.categories.slice(0, 3).map((c) => {
              const category = byId.get(c.id ?? '');
              const Icon = categoryIcon(category?.icon);
              const name = category?.name ?? (member.isSelf ? 'Bez kategorie' : 'Ostatní');
              return { key: c.id ?? 'none', icon: <Icon size={16} aria-hidden />, label: name, value: c.amount, to: to(month, { side: 'expense', status: 'done', category: c.id ?? 'none' }, name) };
            })}
          />
        </>
      )}
    </Card>
  );
}
