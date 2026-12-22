import { ChartColumn, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ITEM_CATEGORIES, useItems, type ItemCategory } from '../../api/evidence';
import { useAccounts, useCategories, useDebts } from '../../api/finance';
import { useGoals } from '../../api/goals';
import { useMembers } from '../../api/hooks';
import { useBalanceSeries, useReport, useReportSeries, type RecordFilter, type Report, type Scope, type SeriesPoint } from '../../api/reports';
import { useCurrentUser } from '../../auth/AuthContext';
import { Bars, SplitBar, type BarRow } from '../../charts/Bars';
import { Columns, type ColumnPoint, type ColumnSeries } from '../../charts/Columns';
import { LineChart } from '../../charts/Line';
import { Card, EmptyState, ErrorState, FormField, IconButton, LoadingState, ProfileAvatar, Segmented } from '../../components';
import { ITEM_ICONS } from '../../evidence/icons';
import { countLabel, monthStart, shortMonth, todayISO } from '../../lib/dates';
import { displayName } from '../../lib/format';
import { categoryIcon } from '../../lib/icons';
import { formatMoney } from '../../lib/money';
import { beforeOf, PERIODS, rangeLabel, rangeOf, shiftRange, stepLabel, stepOf, stepRange, type PeriodKind, type Range, type Step } from '../../lib/period';
import { recordsLink } from '../../lib/recordsLink';
import { ExportMenu } from './ExportMenu';
import { Kpi } from './Kpi';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Období a pohled jsou v adrese, aby šlo přehled poslat a vrátit se k němu tlačítkem zpět. */
function usePeriod() {
  const [params, setParams] = useSearchParams();
  const kind = PERIODS.find((p) => p.value === params.get('obdobi'))?.value ?? 'mesic';
  const scope: Scope = params.get('kdo') === 'domacnost' ? 'household' : 'mine';
  const from = params.get('od') ?? '';
  const to = params.get('do') ?? '';
  const day = DAY.test(from) ? from : todayISO();
  const range: Range = kind === 'vlastni' ? { from: DAY.test(from) ? from : monthStart(todayISO()), to: DAY.test(to) && to >= from ? to : todayISO() } : rangeOf(kind, day);
  const set = (next: { kind?: PeriodKind; scope?: Scope; range?: Range }) => {
    const k = next.kind ?? kind;
    const r = next.range ?? range;
    const s = next.scope ?? scope;
    const p = new URLSearchParams({ obdobi: k, od: r.from });
    if (k === 'vlastni') p.set('do', r.to);
    if (s === 'household') p.set('kdo', 'domacnost');
    setParams(p, { replace: true });
  };
  const setKind = (k: PeriodKind) => {
    const today = todayISO();
    // Přepnutí období zůstane u dneška, když ho dosavadní období obsahuje.
    const anchor = today >= range.from && today <= range.to ? today : range.from;
    set({ kind: k, range: k === 'vlastni' ? range : rangeOf(k, anchor) });
  };
  return { kind, scope, range, set, setKind };
}

const shortLabel = (day: string, step: Step) => (step === 'month' ? shortMonth(day) : `${Number(day.slice(8))}.${step === 'week' ? `${Number(day.slice(5, 7))}.` : ''}`);

function points(series: SeriesPoint[], step: Step, range: Range, filter: Pick<RecordFilter, 'scope' | 'side'>, pick: (p: SeriesPoint) => number[]): ColumnPoint[] {
  return series.map((p) => ({
    key: p.day,
    short: shortLabel(p.day, step),
    title: stepLabel(p.day, step, range),
    values: pick(p),
    to: recordsLink({ ...filter, range: stepRange(p.day, step, range) }),
  }));
}

export function ReportsPage() {
  const { kind, scope, range, set, setKind } = usePeriod();
  const step = stepOf(range);
  const before = beforeOf(kind, range);
  const report = useReport(scope, range, step, before);
  const label = rangeLabel(kind, range);

  return (
    <div className="nd-page">
      <div className="nd-toolbar">
        <Segmented<Scope>
          label="Čí přehled"
          value={scope}
          onChange={(s) => set({ scope: s })}
          options={[
            { value: 'mine', label: 'Moje' },
            { value: 'household', label: 'Domácnost' },
          ]}
        />
        {report.data && <ExportMenu scope={scope} range={range} label={label} report={report.data} />}
      </div>
      <div className="nd-periodbar">
        <Segmented<PeriodKind> label="Období" value={kind} onChange={setKind} options={PERIODS} />
        {kind === 'vlastni' ? (
          <div className="nd-form__row">
            <FormField label="Od" type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && set({ range: { from: e.target.value, to: e.target.value > range.to ? e.target.value : range.to } })} />
            <FormField label="Do" type="date" value={range.to} min={range.from} onChange={(e) => e.target.value >= range.from && set({ range: { ...range, to: e.target.value } })} />
          </div>
        ) : (
          <div className="nd-month">
            <IconButton variant="ghost" label="Předchozí období" icon={<ChevronLeft size={18} />} onClick={() => set({ range: shiftRange(kind, range, -1) })} />
            <strong>{label}</strong>
            <IconButton variant="ghost" label="Další období" icon={<ChevronRight size={18} />} onClick={() => set({ range: shiftRange(kind, range, 1) })} />
          </div>
        )}
      </div>
      {report.isPending && <LoadingState rows={8} />}
      {report.isError && <ErrorState error={report.error} title="Přehled se nepodařilo spočítat" onRetry={() => void report.refetch()} />}
      {report.data && <ReportBody key={scope} report={report.data} stale={report.isPlaceholderData} kind={kind} scope={scope} range={range} step={step} label={label} partial={before.partial} />}
    </div>
  );
}

interface BodyProps {
  report: Report;
  stale: boolean;
  kind: PeriodKind;
  scope: Scope;
  range: Range;
  step: Step;
  label: string;
  partial: boolean;
}

function ReportBody({ report: r, stale, kind, scope, range, step, label, partial }: BodyProps) {
  const user = useCurrentUser();
  const members = useMembers().data ?? [];
  const categories = useCategories().data;
  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories]);
  const mine = scope === 'mine';
  const f = (more: Partial<RecordFilter> = {}): RecordFilter => ({ scope, range, ...more });
  const link = (more: Partial<RecordFilter>, title: string) => recordsLink(f(more), title);
  const t = r.totals;
  const than = partial ? 'minule touto dobou' : 'minule';
  const irregular = t.expense - t.regular;
  const nothing = t.incomes + t.expenses === 0 && t.planned_expense === 0 && t.planned_income === 0;

  const series: ColumnSeries[] = [
    ...(mine ? [{ label: 'Příjmy', color: 'income' as const }] : []),
    { label: mine ? 'Výdaje' : 'Zaplaceno', color: 'expense' },
    { label: 'Naplánováno', color: 'planned', stacked: true },
  ];
  const values = (p: SeriesPoint) => (mine ? [p.income, p.expense, p.planned] : [p.expense, p.planned]);

  return (
    <div className="nd-reports" data-loading={stale || undefined}>
      <div className="nd-kpis nd-reports__wide">
        {mine && <Kpi label="Příjmy" value={t.income} before={r.before.income} than={than} good="up" to={link({ side: 'income', status: 'done' }, 'Příjmy')} />}
        <Kpi label={mine ? 'Výdaje' : 'Zaplacené výdaje'} value={t.expense} before={r.before.expense} than={than} good="down" to={link({ side: 'expense', status: 'done' }, 'Výdaje')} />
        {mine && <Kpi label="Rozdíl" value={t.income - t.expense} sign before={r.before.income - r.before.expense} than={than} good="up" to={link({ status: 'done' }, 'Příjmy a výdaje')} />}
        {!mine && <Kpi label="Čeká na zaplacení" value={t.planned_expense} to={link({ side: 'expense', status: 'planned' }, 'Naplánované výdaje')} />}
        {t.refunds > 0 && <Kpi label="Vratky" value={t.refunds} note="Už odečtené z výdajů" to={link({ refund: true }, 'Vratky')} />}
        {mine && r.shares_due! > 0 && <Kpi label="Zbývá doplatit podíly" value={r.shares_due!} to="/finance/spolecne" />}
      </div>

      {nothing && (
        <Card className="nd-reports__wide">
          <EmptyState icon={<ChartColumn size={20} />} title={`${label}: žádné záznamy`} text="Zvol jiné období, nebo zapiš první příjem či výdaj." />
        </Card>
      )}

      {!nothing && r.series.length > 1 && (
        <Card className="nd-reports__wide" title={mine ? 'Příjmy a výdaje' : 'Výdaje domácnosti'}>
          <Columns label={mine ? 'Příjmy a výdaje v čase' : 'Výdaje v čase'} series={series} points={points(r.series, step, range, { scope, side: mine ? undefined : 'expense' }, values)} total={{ title: label, to: link({}, 'Všechny pohyby') }} />
        </Card>
      )}

      {r.categories.length > 0 && (
        <Card title="Výdaje podle kategorií">
          <Bars
            rows={r.categories.map((c): BarRow => {
              const category = byId.get(c.id ?? '');
              const Icon = categoryIcon(category?.icon);
              const name = category?.name ?? 'Bez kategorie';
              return {
                key: c.id ?? 'none',
                icon: <Icon size={16} aria-hidden />,
                label: name,
                value: c.amount,
                detail: `${t.expense > 0 ? `${Math.round((c.amount / t.expense) * 100)} % výdajů, ` : ''}${countLabel(c.count, 'záznam', 'záznamy', 'záznamů')}`,
                to: link({ side: 'expense', status: 'done', category: c.id ?? 'none' }, name),
              };
            })}
          />
        </Card>
      )}

      {t.expense + t.planned_expense > 0 && (
        <Card title="Skutečnost a plán">
          <SplitBar
            label="Zaplacené a naplánované výdaje"
            parts={[
              { label: 'Zaplaceno', value: t.expense, color: 'main', to: link({ side: 'expense', status: 'done' }, 'Zaplacené výdaje') },
              { label: 'Ještě naplánováno', value: t.planned_expense, color: 'rest', to: link({ side: 'expense', status: 'planned' }, 'Naplánované výdaje') },
            ]}
          />
        </Card>
      )}

      {t.expense > 0 && (
        <Card title="Pravidelné a ostatní výdaje">
          <SplitBar
            label="Pravidelné a ostatní výdaje"
            parts={[
              { label: 'Pravidelné platby', value: t.regular, color: 'main', to: link({ side: 'expense', status: 'done', regular: true }, 'Pravidelné výdaje') },
              { label: 'Ostatní výdaje', value: irregular, color: 'rest', to: link({ side: 'expense', status: 'done', regular: false }, 'Ostatní výdaje') },
            ]}
          />
        </Card>
      )}

      {r.regular.length > 0 && (
        <Card title="Pravidelné platby" detailTo="/finance/pravidelne" detailLabel="Všechny">
          <Bars rows={r.regular.map((p) => ({ key: p.id, label: p.title, value: p.amount, detail: countLabel(p.count, 'platba', 'platby', 'plateb'), to: link({ recurring: p.id }, p.title) }))} />
        </Card>
      )}

      {r.members && r.members.length > 0 && (
        <Card title="Podíly členů" detailTo="/finance/spolecne" detailLabel="Společné výdaje">
          <Bars
            rows={r.members.map((m): BarRow => {
              const member = members.find((x) => x.id === m.user_id);
              const name = member ? displayName(member) : 'Bývalý člen';
              return {
                key: m.user_id,
                icon: member && <ProfileAvatar person={member} size={24} />,
                label: member?.id === user.id ? `${name} (ty)` : name,
                value: m.share,
                of: Math.max(...r.members!.map((x) => x.share)),
                detail: m.paid >= m.share ? 'Všechno zaplaceno' : `Zaplaceno ${formatMoney(m.paid)}, zbývá ${formatMoney(m.share - m.paid)}`,
                to: link({ side: 'expense', member: m.user_id }, `Podíl: ${name}`),
              };
            })}
          />
        </Card>
      )}

      {r.shops.length > 0 && (
        <Card title="Nákupy podle obchodu" detailTo="/evidence" detailLabel="Všechny nákupy">
          <Bars
            rows={r.shops.map((s) => ({
              key: s.shop || '-',
              label: s.shop || 'Obchod neuvedený',
              value: s.amount,
              detail: countLabel(s.count, 'nákup', 'nákupy', 'nákupů'),
              to: `/evidence?${new URLSearchParams({ obchod: s.shop, od: range.from, do: range.to, ...(mine ? {} : { kdo: 'domacnost' }) })}`,
            }))}
          />
        </Card>
      )}

      {kind !== 'rok' && <MonthsCard scope={scope} until={range.to} series={series} values={values} />}
      {mine && <BalanceCard range={range} step={step} />}
      <DebtsCard />
      <PropertyCard scope={scope} />
      <GoalsCard scope={scope} />
    </div>
  );
}

/** Posledních dvanáct měsíců, ať je zvolené jakkoli krátké období. */
function MonthsCard({ scope, until, series, values }: { scope: Scope; until: string; series: ColumnSeries[]; values: (p: SeriesPoint) => number[] }) {
  const last = until > todayISO() ? todayISO() : until;
  const range = { from: monthStart(last, -11), to: rangeOf('mesic', last).to };
  const query = useReportSeries(scope, range, 'month');
  if (!query.data?.some((p) => p.income || p.expense || p.planned)) return null;
  return (
    <Card className="nd-reports__wide" title="Vývoj po měsících">
      <Columns
        label="Vývoj po měsících"
        series={series}
        points={points(query.data, 'month', range, { scope, side: scope === 'mine' ? undefined : 'expense' }, values)}
        total={{ title: 'Posledních 12 měsíců', to: recordsLink({ scope, range }, 'Posledních 12 měsíců') }}
      />
    </Card>
  );
}

function BalanceCard({ range, step }: { range: Range; step: Step }) {
  const accounts = useAccounts().data ?? [];
  const user = useCurrentUser();
  const own = accounts.some((a) => a.owner_id === user.id);
  // Za jeden den nebo budoucnost graf nic neřekne, ukáže se posledních třicet dní.
  const today = todayISO();
  const wide = range.from === range.to || range.from > today ? { from: shiftRange('vlastni', { from: today, to: today }, -29).from, to: today } : range;
  const used = wide === range ? step : 'day';
  const query = useBalanceSeries(wide, used, own);
  if (!own || !query.data || query.data.length < 2) return null;
  let start = wide.from;
  return (
    <Card className="nd-reports__wide" title="Vývoj zůstatku" detailTo="/finance/ucty" detailLabel="Účty">
      <LineChart
        label="Zůstatek na mých účtech"
        unit="na všech mých účtech"
        points={query.data.map((p) => {
          const from = start;
          start = shiftRange('den', { from: p.day, to: p.day }, 1).from;
          return { key: p.day, short: shortLabel(p.day, used), title: used === 'day' ? stepLabel(p.day, 'day', wide) : `Konec: ${stepLabel(p.day, 'day', wide)}`, value: p.balance, to: recordsLink({ scope: 'mine', range: { from: from > p.day ? p.day : from, to: p.day } }) };
        })}
      />
    </Card>
  );
}

function DebtsCard() {
  const user = useCurrentUser();
  const debts = (useDebts().data ?? []).filter((d) => d.owner_id === user.id && d.repaid! < d.amount!);
  if (!debts.length) return null;
  const left = (d: (typeof debts)[number]) => d.amount! - d.repaid!;
  const sum = (own: boolean) => debts.filter((d) => (d.type === 'receivable') !== own).reduce((a, d) => a + left(d), 0);
  return (
    <Card title="Závazky a pohledávky" detailTo="/finance/ucty" detailLabel="Půjčky">
      <p className="nd-muted nd-small">
        Dlužím {formatMoney(sum(true))}, mně dluží {formatMoney(sum(false))}.
      </p>
      <Bars rows={debts.map((d) => ({ key: d.id!, label: d.title!, value: d.repaid!, of: d.amount!, detail: `${d.type === 'receivable' ? 'Dluží mi' : 'Dlužím'}: splaceno z ${formatMoney(d.amount!)}, zbývá ${formatMoney(left(d))}`, to: `/finance/zaznam/${d.id}` }))} />
    </Card>
  );
}

function PropertyCard({ scope }: { scope: Scope }) {
  const user = useCurrentUser();
  const items = (useItems().data ?? []).filter((i) => i.status === 'owned' && (scope === 'household' ? i.household_id !== null : i.household_id === null && i.owner_id === user.id));
  const sums = (Object.keys(ITEM_CATEGORIES) as ItemCategory[])
    .map((c) => {
      const list = items.filter((i) => i.category === c);
      return { c, count: list.length, value: list.reduce((a, i) => a + (i.estimated_value ?? i.price ?? 0), 0) };
    })
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);
  if (!sums.length) return null;
  return (
    <Card title={scope === 'household' ? 'Společný majetek' : 'Můj majetek'} detailTo="/evidence/majetek" detailLabel="Majetek">
      <Bars
        rows={sums.map((s) => {
          const Icon = ITEM_ICONS[s.c];
          return { key: s.c, icon: <Icon size={16} aria-hidden />, label: ITEM_CATEGORIES[s.c], value: s.value, detail: countLabel(s.count, 'věc', 'věci', 'věcí'), to: `/evidence/majetek?druh=${s.c}` };
        })}
      />
      <p className="nd-muted nd-small">Odhadovaná hodnota, u věcí bez odhadu pořizovací cena.</p>
    </Card>
  );
}

function GoalsCard({ scope }: { scope: Scope }) {
  const user = useCurrentUser();
  const goals = (useGoals().data ?? []).filter((g) => g.status === 'active' && (scope === 'household' ? g.household_id !== null : g.household_id === null && g.owner_id === user.id));
  if (!goals.length) return null;
  return (
    <Card title="Plnění cílů" detailTo="/cile" detailLabel="Cíle">
      <Bars rows={goals.map((g) => ({ key: g.id, label: g.title, value: g.saved, of: g.target, detail: `${Math.round((g.saved / g.target) * 100)} % z ${formatMoney(g.target)}`, to: `/cile/${g.id}` }))} />
    </Card>
  );
}

