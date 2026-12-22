import { CalendarCheck, ChevronLeft, ChevronRight, Info, PiggyBank } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { guruOn, useComparison, useGuruPlan, useGuruSettings, type Comparison, type PeriodPart } from '../../api/guru';
import { Card, EmptyState, ErrorState, IconButton, LoadingState } from '../../components';
import { verdictOf } from '../../guru/compare';
import { FinishedTask } from '../../guru/TaskRow';
import { formatMonthOf, monthStart, todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { beforeOf, rangeOf } from '../../lib/period';
import { recordsLink } from '../../lib/recordsLink';

/** Hodnocení jednoho měsíce proti předchozímu. Rozběhnutý měsíc se srovnává se stejně dlouhým začátkem. */
export function MonthPage() {
  const [params, setParams] = useSearchParams();
  const settings = useGuruSettings().data;
  const today = todayISO();
  const current = monthStart(today);
  const asked = params.get('mesic') ?? '';
  // Bez volby se ukáže poslední celý měsíc.
  const month = /^\d{4}-\d{2}$/.test(asked) && `${asked}-01` <= current ? `${asked}-01` : monthStart(today, -1);
  const range = rangeOf('mesic', month);
  const { partial, ...before } = beforeOf('mesic', range, today);
  const query = useComparison(partial ? { from: range.from, to: today } : range, before);
  const tasks = (useGuruPlan().data ?? []).filter((t) => (t.status === 'done' || t.status === 'missed') && t.to_on >= range.from && t.to_on <= range.to);
  const go = (n: number) => setParams({ mesic: monthStart(month, n).slice(0, 7) }, { replace: true });

  return (
    <>
      <div className="nd-month">
        <IconButton variant="ghost" label="Předchozí měsíc" icon={<ChevronLeft size={18} />} onClick={() => go(-1)} />
        <strong>{formatMonthOf(month)}</strong>
        <IconButton variant="ghost" label="Další měsíc" icon={<ChevronRight size={18} />} disabled={month >= current} onClick={() => go(1)} />
      </div>
      {query.isPending && <LoadingState rows={8} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && (
        <div className="nd-reports" data-loading={query.isPlaceholderData || undefined}>
          {guruOn(settings, 'monthly') && <Summary now={query.data.now} partial={partial} link={recordsLink({ scope: 'mine', range, status: 'done' }, formatMonthOf(month))} />}
          {guruOn(settings, 'compare') && <SavingCard data={query.data} partial={partial} />}
          {tasks.length > 0 && (
            <Card title="Úkoly, které v měsíci skončily" icon={<CalendarCheck size={18} />}>
              <ul className="nd-rows">
                {tasks.map((t) => (
                  <FinishedTask key={t.id} task={t} />
                ))}
              </ul>
            </Card>
          )}
          {guruOn(settings, 'compare') && query.data.enough && <CompareCard data={query.data} partial={partial} />}
        </div>
      )}
    </>
  );
}

function Summary({ now, partial, link }: { now: PeriodPart; partial: boolean; link: string }) {
  if (!now.records) {
    return (
      <Card>
        <EmptyState title="V tomhle měsíci nejsou záznamy" text="Vyber jiný měsíc." />
      </Card>
    );
  }
  const left = now.income - now.expense;
  const rate = now.income > 0 ? Math.round((left / now.income) * 100) : null;
  return (
    <Card title={partial ? 'Měsíc zatím' : 'Hodnocení měsíce'} icon={<CalendarCheck size={18} />} detailTo={link} detailLabel="Záznamy">
      <p className="nd-headline">
        {left >= 0 ? `${partial ? 'Zatím ti zůstává' : 'Zůstalo ti'} ${formatMoney(left)}${rate !== null ? `, to je ${rate} % příjmů` : ''}.` : `${partial ? 'Zatím jsou výdaje' : 'Výdaje byly'} o ${formatMoney(-left)} vyšší než příjmy.`}
      </p>
      <dl className="nd-facts">
        <div>
          <dt>Příjmy</dt>
          <dd>{formatMoney(now.income)}</dd>
        </div>
        <div>
          <dt>Výdaje</dt>
          <dd>{formatMoney(now.expense)}</dd>
        </div>
        {now.once > 0 && (
          <div>
            <dt>Z toho jednorázové příjmy</dt>
            <dd>{formatMoney(now.once)}</dd>
          </div>
        )}
        {now.exceptional > 0 && (
          <div>
            <dt>Z toho mimořádné výdaje</dt>
            <dd>{formatMoney(now.exceptional)}</dd>
          </div>
        )}
      </dl>
    </Card>
  );
}

function SavingCard({ data, partial }: { data: Comparison; partial: boolean }) {
  const v = verdictOf(data);
  const than = partial ? 'než minulý měsíc touto dobou' : 'než předchozí měsíc';
  return (
    <Card title="Skutečná úspora" icon={<PiggyBank size={18} />}>
      {!v.reliable ? (
        <p className="nd-muted">Na poctivé srovnání je zatím málo záznamů. Potřebuji dva měsíce, ve kterých zapisuješ průběžně.</p>
      ) : (
        <>
          <p className="nd-headline">
            {v.saved >= 0 ? (
              <>
                Za běžné věci je to o <strong className="nd-warning">{formatMoney(v.saved)}</strong> méně {than}.
              </>
            ) : (
              <>
                Za běžné věci je to o <strong>{formatMoney(-v.saved)}</strong> víc {than}.
              </>
            )}
          </p>
          {v.notes.length > 0 && (
            <ul className="nd-notes">
              {v.notes.map((n) => (
                <li key={n}>
                  <Info size={15} aria-hidden /> {n}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="nd-small nd-muted">Počítají se jen běžné výdaje za stejně dlouhou dobu. Pravidelné platby a mimořádné výdaje jsou zvlášť.</p>
    </Card>
  );
}

function CompareCard({ data: { now, before }, partial }: { data: Comparison; partial: boolean }) {
  const rows: [string, keyof PeriodPart][] = [
    ['Příjmy', 'income'],
    ['Výdaje celkem', 'expense'],
    ['Běžné výdaje', 'common'],
    ['Pravidelné platby', 'regular'],
    ['Mimořádné výdaje', 'exceptional'],
    ['Splatné a nezaplacené', 'waiting'],
  ];
  return (
    <Card className="nd-reports__wide" title="Srovnání">
      <div className="nd-table-wrap" tabIndex={0} role="group" aria-label="Tabulka">
        <table className="nd-charttable">
          <thead>
            <tr>
              <th scope="col">Část</th>
              <th scope="col">Tento měsíc</th>
              <th scope="col">{partial ? 'Minule touto dobou' : 'Předchozí měsíc'}</th>
              <th scope="col">Rozdíl</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, k]) => {
              const diff = now[k] - before[k];
              return (
                <tr key={k}>
                  <th scope="row">{label}</th>
                  <td>{formatMoney(now[k])}</td>
                  <td>{formatMoney(before[k])}</td>
                  <td>
                    {diff > 0 ? '+' : diff < 0 ? '−' : ''}
                    {formatMoney(Math.abs(diff))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
