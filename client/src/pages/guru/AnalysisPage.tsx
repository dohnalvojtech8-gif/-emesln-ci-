import { ArrowDownRight, ArrowUpRight, CircleHelp, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAccounts, useCategories } from '../../api/finance';
import { guruOn, markExpense, useGuru, useGuruSettings, useHouseholdGuru, type GuruFacts, type GuruMoney, type MyGuruFacts, type Stability } from '../../api/guru';
import { useBalanceSeries, useReportSeries, type Scope } from '../../api/reports';
import { useCurrentUser } from '../../auth/AuthContext';
import { Bars, SplitBar } from '../../charts/Bars';
import { Columns } from '../../charts/Columns';
import { LineChart } from '../../charts/Line';
import { Button, Card, EmptyState, ErrorState, LoadingState, Pill, Segmented } from '../../components';
import { useAction } from '../../hooks/useAction';
import { addDays, countLabel, formatDate, formatMonthOf, monthStart, shortMonth } from '../../lib/dates';
import { categoryIcon } from '../../lib/icons';
import { formatMoney, roundMoney } from '../../lib/money';
import type { Range, Step } from '../../lib/period';
import { recordsLink } from '../../lib/recordsLink';
import { points } from '../reports/points';

/** Rozbor osobních financí a zvlášť rozbor domácnosti. Obojí se nikdy nemíchá. */
export function AnalysisPage() {
  const [params, setParams] = useSearchParams();
  const scope: Scope = params.get('kdo') === 'domacnost' ? 'household' : 'mine';
  const mine = useGuru(scope === 'mine');
  const shared = useHouseholdGuru(scope === 'household');
  const query = scope === 'mine' ? mine : shared;
  return (
    <>
      <div className="nd-toolbar">
        <Segmented<Scope>
          label="Čí rozbor"
          value={scope}
          onChange={(s) => setParams(s === 'household' ? { kdo: 'domacnost' } : {}, { replace: true })}
          options={[
            { value: 'mine', label: 'Moje' },
            { value: 'household', label: 'Domácnost' },
          ]}
        />
      </div>
      <p className="nd-small nd-muted">{scope === 'mine' ? 'Tvůj rozbor vidíš jen ty.' : 'Jen společné výdaje, osobní finance členů v něm nejsou.'}</p>
      {query.isPending && <LoadingState rows={8} />}
      {query.isError && <ErrorState error={query.error} title="Rozbor se nepodařilo spočítat" onRetry={() => void query.refetch()} />}
      {query.data && <Analysis key={scope} scope={scope} facts={query.data} mine={scope === 'mine' ? mine.data : undefined} />}
    </>
  );
}

function Analysis({ scope, facts: f, mine }: { scope: Scope; facts: GuruFacts; mine?: MyGuruFacts }) {
  const settings = useGuruSettings().data;
  if (!f.months.length) {
    return (
      <Card>
        <EmptyState title="Zatím není co rozebírat" text={scope === 'mine' ? 'Zapiš první příjem a výdaje. Po prvním celém měsíci guru pozná tvoje zvyky.' : 'Domácnost zatím nemá žádný zaplacený společný výdaj.'} />
      </Card>
    );
  }
  return (
    <div className="nd-reports">
      {mine && guruOn(settings, 'income') && <IncomeCard facts={mine} />}
      {guruOn(settings, 'spending') && <KindsCard scope={scope} facts={f} />}
      <FlowCard scope={scope} today={f.today} />
      {guruOn(settings, 'spending') && <CategoriesCard scope={scope} facts={f} warn={guruOn(settings, 'overspending')} />}
      {guruOn(settings, 'unusual') && f.unusual.length > 0 && <UnusualCard facts={f} />}
      {mine && <SavingsCard facts={mine} />}
      {mine && <BalanceCard today={f.today} />}
    </div>
  );
}

const STABILITY: Record<Stability, { label: string; tone: 'success' | 'blue' | 'orange'; text: string }> = {
  unknown: { label: 'Zatím nevím', tone: 'blue', text: 'Na posouzení stálosti potřebuji tři celé měsíce s příjmem, který se opakuje.' },
  stable: { label: 'Stálý', tone: 'success', text: 'Příjem je měsíc od měsíce podobný. Pro plánování beru tvůj běžný měsíc.' },
  varying: { label: 'Kolísá', tone: 'orange', text: 'Příjem se mění, proto pro plánování beru průměr slabší poloviny měsíců.' },
  irregular: { label: 'Nepravidelný', tone: 'orange', text: 'Příjem se hodně mění, proto pro plánování beru průměr slabší poloviny měsíců.' },
};
const SOURCE = { regular: 'Pravidelný', repeated: 'Opakuje se', once: 'Jednorázový' } as const;

function IncomeCard({ facts: f }: { facts: MyGuruFacts }) {
  const m: GuruMoney = f.money;
  const whole = f.months.filter((x) => x.whole).slice(-6);
  const best = whole.reduce((a, x) => (x.income > a.income ? x : a), whole[0]!);
  const worst = whole.reduce((a, x) => (x.income < a.income ? x : a), whole[0]!);
  const look = STABILITY[m.stability];
  return (
    <Card title="Příjmy" detailTo={recordsLink({ scope: 'mine', range: { from: monthStart(f.today, -6), to: f.today }, side: 'income', status: 'done' }, 'Příjmy')} detailLabel="Záznamy">
      <p>
        <Pill tone={look.tone}>{look.label}</Pill> {look.text}
      </p>
      {whole.length > 0 && (
        <dl className="nd-facts">
          <div>
            <dt>Průměr za měsíc</dt>
            <dd>{formatMoney(m.average_income ?? 0)}</dd>
          </div>
          <div>
            <dt>Pro plánování počítám</dt>
            <dd>{formatMoney(m.careful_income ?? 0)}</dd>
          </div>
          <div>
            <dt>Nejsilnější: {formatMonthOf(best.month)}</dt>
            <dd>{formatMoney(best.income)}</dd>
          </div>
          <div>
            <dt>Nejslabší: {formatMonthOf(worst.month)}</dt>
            <dd>{formatMoney(worst.income)}</dd>
          </div>
        </dl>
      )}
      {f.sources.length > 0 && (
        <ul className="nd-rows">
          {f.sources.map((s) => (
            <li key={`${s.title}${s.kind}`} className="nd-row">
              <span className="nd-row__text nd-row__text--wrap">
                <strong>{s.title}</strong>
                <span>
                  {SOURCE[s.kind]}, {countLabel(s.records, 'příjem', 'příjmy', 'příjmů')}, naposledy {formatDate(s.last_on)}
                </span>
              </span>
              <span className="nd-row__amount">{formatMoney(s.total)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="nd-small nd-muted">Průměr a částka pro plánování jsou bez jednorázových příjmů. Zdroje za posledních šest měsíců.</p>
    </Card>
  );
}

const STEPS: { value: Step; label: string; range: (today: string) => Range; title: string }[] = [
  { value: 'day', label: 'Dny', range: (t) => ({ from: addDays(t, -29), to: t }), title: 'Posledních 30 dní' },
  { value: 'week', label: 'Týdny', range: (t) => ({ from: addDays(t, -83), to: t }), title: 'Posledních 12 týdnů' },
  { value: 'month', label: 'Měsíce', range: (t) => ({ from: monthStart(t, -11), to: t }), title: 'Posledních 12 měsíců' },
];

function FlowCard({ scope, today }: { scope: Scope; today: string }) {
  const [step, setStep] = useState<Step>('month');
  const chosen = STEPS.find((s) => s.value === step)!;
  const range = chosen.range(today);
  const query = useReportSeries(scope, range, step);
  const mine = scope === 'mine';
  return (
    <Card className="nd-reports__wide" title={mine ? 'Příjmy a výdaje v čase' : 'Výdaje domácnosti v čase'} actions={<Segmented<Step> label="Krok grafu" value={step} onChange={setStep} options={STEPS} />}>
      {query.isPending && <LoadingState rows={5} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && (
        <Columns
          label="Vývoj v čase"
          series={mine ? [{ label: 'Příjmy', color: 'income' }, { label: 'Výdaje', color: 'expense' }] : [{ label: 'Výdaje', color: 'expense' }]}
          points={points(query.data, step, range, { scope, side: mine ? undefined : 'expense' }, (p) => (mine ? [p.income, p.expense] : [p.expense]))}
          total={{ title: chosen.title, to: recordsLink({ scope, range, side: mine ? undefined : 'expense', status: 'done' }, chosen.title) }}
        />
      )}
    </Card>
  );
}

const MIN_DIFF = 20000;

function CategoriesCard({ scope, facts: f, warn }: { scope: Scope; facts: GuruFacts; warn: boolean }) {
  const byId = new Map((useCategories().data ?? []).map((c) => [c.id, c]));
  const rows = f.categories.filter((c) => c.now > 0 || (c.before ?? 0) > 0);
  const total = rows.reduce((a, c) => a + Math.max(0, c.now), 0);
  const range = { from: monthStart(f.today), to: f.today };
  const known = f.months.some((m) => m.whole);
  if (!rows.length) return null;
  return (
    <Card className="nd-reports__wide" title={`Kategorie: ${formatMonthOf(f.today)}`}>
      <p className="nd-small nd-muted">{known ? 'Srovnání s průměrem předchozích měsíců ke stejnému dni. Mimořádné výdaje se do upozornění nepočítají.' : 'Srovnání s vlastní historií přijde po prvním celém měsíci.'}</p>
      <ul className="nd-cats">
        {rows.map((c) => {
          const category = byId.get(c.id ?? '');
          const Icon = categoryIcon(category?.icon);
          const name = category?.name ?? 'Bez kategorie';
          const diff = c.before === null ? 0 : c.now - c.before;
          const over = warn && c.before_common !== null && c.before_common > 0 && c.now_common >= 1.3 * c.before_common && c.now_common - c.before_common >= 50000;
          return (
            <li key={c.id ?? 'none'}>
              <Link to={recordsLink({ scope, range, side: 'expense', status: 'done', category: c.id ?? 'none' }, name)} className="nd-cat">
                <span className="nd-cat__name">
                  <Icon size={17} aria-hidden />
                  <span>
                    <strong>{name}</strong>
                    <span className="nd-small nd-muted">
                      {countLabel(c.records, 'výdaj', 'výdaje', 'výdajů')}
                      {c.records > 0 && `, průměrně ${formatMoney(roundMoney(c.now / c.records))}`}
                      {total > 0 && c.now > 0 && `, ${Math.round((c.now / total) * 100)} % výdajů`}
                    </span>
                  </span>
                </span>
                <span className="nd-cat__sum">
                  <strong>{formatMoney(c.now)}</strong>
                  {c.before !== null && (
                    <span className={`nd-small ${over ? 'nd-warning' : 'nd-muted'}`}>
                      {over && <TriangleAlert size={13} aria-hidden />}
                      {!over && Math.abs(diff) >= MIN_DIFF && (diff > 0 ? <ArrowUpRight size={13} aria-hidden /> : <ArrowDownRight size={13} aria-hidden />)}
                      {Math.abs(diff) < MIN_DIFF ? 'jako obvykle' : `o ${formatMoney(roundMoney(Math.abs(diff)))} ${diff > 0 ? 'víc' : 'méně'} než obvykle`}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function KindsCard({ scope, facts: f }: { scope: Scope; facts: GuruFacts }) {
  const whole = f.months.filter((m) => m.whole).slice(-3);
  const used = whole.length ? whole : f.months.slice(-1);
  const sum = (pick: (m: GuruFacts['months'][number]) => number) => used.reduce((a, m) => a + pick(m), 0);
  const range = { from: used[0]!.month, to: whole.length ? addDays(monthStart(f.today), -1) : f.today };
  const link = (regular: boolean, title: string) => recordsLink({ scope, range, side: 'expense', status: 'done', regular }, title);
  const top = f.recurring.slice(0, 6);
  if (!sum((m) => m.expense)) return null;
  return (
    <Card title="Druhy výdajů">
      <p className="nd-small nd-muted">{whole.length ? `Součet za ${countLabel(whole.length, 'poslední celý měsíc', 'poslední celé měsíce', 'posledních celých měsíců')}.` : 'Zatím jen rozběhnutý měsíc.'}</p>
      <SplitBar
        label="Druhy výdajů"
        parts={[
          { label: 'Běžné', value: sum((m) => m.common), color: 'main', to: link(false, 'Ostatní výdaje') },
          { label: 'Pravidelné platby', value: sum((m) => m.regular), color: 'rest', to: link(true, 'Pravidelné výdaje') },
          ...(sum((m) => m.exceptional) > 0 ? [{ label: 'Mimořádné', value: sum((m) => m.exceptional), color: 'extra' as const, to: link(false, 'Ostatní výdaje') }] : []),
        ]}
      />
      {top.length > 0 && (
        <>
          <h3 className="nd-subhead">Pravidelné platby za měsíc</h3>
          <Bars rows={top.map((r) => ({ key: r.id, label: r.title, value: r.monthly, detail: scope === 'mine' && r.shared ? 'Tvůj podíl na společné platbě' : undefined, to: `/finance/pravidelne/${r.id}` }))} color="rest" />
        </>
      )}
    </Card>
  );
}

/** Neobvyklé výdaje. Uživatel řekne, jestli šlo o mimořádnost, a guru podle toho počítá dál. */
function UnusualCard({ facts: f }: { facts: GuruFacts }) {
  const { busy, run } = useAction();
  return (
    <Card title="Neobvyklé výdaje" icon={<CircleHelp size={18} />}>
      <p className="nd-small nd-muted">Mimořádný výdaj (oprava auta, dovolená) se do běžných výdajů nepočítá. Když se guru splete, oprav ho.</p>
      <ul className="nd-tasks">
        {f.unusual.map((u) => (
          <li key={u.id} className="nd-task">
            <Link className="nd-task__head" to={`/finance/zaznam/${u.id}`}>
              <span className="nd-row__text nd-row__text--wrap">
                <strong>{u.title}</strong>
                <span>
                  {formatDate(u.day)}
                  {u.usual > 0 && u.usual < u.amount && `, obvykle ${formatMoney(roundMoney(u.usual))}`}
                </span>
              </span>
              <span className="nd-row__amount">{formatMoney(u.amount)}</span>
            </Link>
            <div className="nd-tip__actions" role="group" aria-label={`Zařazení: ${u.title}`}>
              <Button aria-pressed={u.exceptional} className={u.exceptional ? 'nd-btn--on' : undefined} disabled={busy} onClick={() => void run(() => markExpense(u.id, true), 'Beru to jako mimořádný výdaj.')}>
                Mimořádný
              </Button>
              <Button aria-pressed={!u.exceptional} className={u.exceptional ? undefined : 'nd-btn--on'} disabled={busy} onClick={() => void run(() => markExpense(u.id, false), 'Beru to jako běžný výdaj.')}>
                Běžný
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function SavingsCard({ facts: f }: { facts: MyGuruFacts }) {
  if (f.months.length < 2) return null;
  return (
    <Card className="nd-reports__wide" title="Kolik zůstalo na konci měsíce">
      <LineChart
        label="Rozdíl příjmů a výdajů po měsících"
        unit="zůstalo z příjmů"
        points={f.months.map((m) => ({
          key: m.month,
          short: shortMonth(m.month),
          title: `${formatMonthOf(m.month)}${m.month === monthStart(f.today) ? ', zatím' : ''}`,
          value: m.income - m.expense,
          to: recordsLink({ scope: 'mine', range: { from: m.month, to: addDays(monthStart(m.month, 1), -1) }, status: 'done' }, formatMonthOf(m.month)),
        }))}
      />
    </Card>
  );
}

function BalanceCard({ today }: { today: string }) {
  const user = useCurrentUser();
  const own = (useAccounts().data ?? []).some((a) => a.owner_id === user.id);
  const range = { from: addDays(today, -89), to: today };
  const query = useBalanceSeries(range, 'week', own);
  if (!query.data || query.data.length < 2) return null;
  return (
    <Card className="nd-reports__wide" title="Vývoj zůstatku" detailTo="/finance/ucty" detailLabel="Účty">
      <LineChart
        label="Zůstatek na mých účtech"
        unit="na všech mých účtech"
        points={query.data.map((p) => ({ key: p.day, short: `${Number(p.day.slice(8))}.${Number(p.day.slice(5, 7))}.`, title: formatDate(p.day), value: p.balance, to: recordsLink({ scope: 'mine', range: { from: addDays(p.day, -6), to: p.day } }) }))}
      />
    </Card>
  );
}
