import { CalendarClock, ChevronRight, GraduationCap, HandCoins, Landmark, ListChecks, Receipt, ShieldCheck, ShoppingBag, Sparkles, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCategories } from '../../api/finance';
import { guruOn, useGuru, useGuruPlan, useGuruSettings, type MyGuruFacts } from '../../api/guru';
import { Card, EmptyState, ErrorState, LinkButton, LoadingState } from '../../components';
import { LESSONS } from '../../guru/lessons';
import { MoneyBreakdown } from '../../guru/MoneyBreakdown';
import { PurchaseCheck } from '../../guru/PurchaseCheck';
import { ScoreView } from '../../guru/ScoreView';
import { scoreOf } from '../../guru/score';
import { TaskRow } from '../../guru/TaskRow';
import { TipCard } from '../../guru/TipCard';
import { tipsOf } from '../../guru/tips';
import { countLabel, formatDate, formatDay, formatMonthOf } from '../../lib/dates';
import { formatMoney, roundMoney } from '../../lib/money';

const KIND = { bill: { icon: Receipt, label: 'Platba' }, share: { icon: HandCoins, label: 'Podíl na společné platbě' }, debt: { icon: Landmark, label: 'Splatnost dluhu' } } as const;

export function GuruPage() {
  const settings = useGuruSettings().data;
  const guru = useGuru();
  const plan = useGuruPlan();
  const categories = useCategories().data ?? [];
  if (guru.isPending) return <LoadingState rows={8} />;
  if (guru.isError) return <ErrorState error={guru.error} title="Rozbor se nepodařilo spočítat" onRetry={() => void guru.refetch()} />;
  const f = guru.data;
  const tasks = plan.data ?? [];
  const active = tasks.filter((t) => t.status === 'active');
  const tip = guruOn(settings, 'savings') && plan.data ? tipsOf(f, categories, tasks)[0] : undefined;
  const lesson = guruOn(settings, 'lessons') ? LESSONS.find((l) => !['read', 'hidden'].includes(settings!.lessons[l.id] ?? '') && l.reason(f)) : undefined;

  return (
    <div className="nd-reports">
      <SafeMoney facts={f} />
      <div className="nd-stack">
        {f.money.accounts > 0 && (
          <Card title="Můžu si to koupit?" icon={<ShoppingBag size={18} />}>
            <PurchaseCheck money={f.money} />
          </Card>
        )}
        <Pace facts={f} />
        {guruOn(settings, 'goals') && active.length > 0 && (
          <Card title="Můj plán" icon={<ListChecks size={18} />} detailTo="/guru/plan" detailLabel="Celý plán">
            <ul className="nd-tasks">
              {active.slice(0, 3).map((t) => (
                <TaskRow key={t.id} task={t} />
              ))}
            </ul>
          </Card>
        )}
        {tip && <TipCard key={tip.id} tip={tip} />}
      </div>
      {guruOn(settings, 'score') && (
        <Card title="Finanční zdraví" icon={<ShieldCheck size={18} />}>
          <ScoreView score={scoreOf(f)} />
        </Card>
      )}
      {lesson && (
        <Link to={`/guru/lekce?lekce=${lesson.id}`} className="nd-lessonlink nd-reports__wide">
          <GraduationCap size={22} aria-hidden />
          <span>
            <strong>{lesson.title}</strong>
            <span className="nd-small nd-muted">
              {lesson.reason(f)} Lekce na {countLabel(lesson.minutes, 'minutu', 'minuty', 'minut')}.
            </span>
          </span>
          <ChevronRight size={18} aria-hidden />
        </Link>
      )}
    </div>
  );
}

function SafeMoney({ facts: f }: { facts: MyGuruFacts }) {
  const m = f.money;
  if (!m.accounts) {
    return (
      <Card className="nd-reports__wide">
        <EmptyState
          icon={<Wallet size={20} />}
          title="Kolik máš opravdu volných peněz?"
          text="Guru to spočítá ze zůstatku, blížících se plateb a běžných výdajů. Přidej účet se zůstatkem, stačí i hotovost."
          action={<LinkButton to="/finance/ucty" variant="primary">Přidat účet</LinkButton>}
        />
      </Card>
    );
  }
  const until = m.next_income && m.next_income.day > m.until ? `do ${formatDate(m.until)}, potom přijde ${m.next_income.title}` : `do ${formatDate(m.until)}`;
  const weeks = m.month_expense > 0 ? Math.floor((Math.max(0, m.balance + m.savings) / m.month_expense) * 4.35) : null;
  const monthly = m.careful_income !== null ? m.careful_income - m.month_expense : null;
  return (
    <Card className="nd-reports__wide" title="Bezpečně volné peníze" icon={<Sparkles size={18} />}>
      <div className="nd-safe">
        <div className="nd-safe__main">
          <p className="nd-safe__number">
            <strong className={m.safe > 0 ? 'nd-success' : 'nd-warning'}>{formatMoney(Math.max(0, m.safe))}</strong>
            <span className="nd-muted">{until}</span>
          </p>
          <p>
            {m.balance > 0
              ? `${formatMoney(m.balance)} na účtu neznamená ${formatMoney(m.balance)} volných peněz. `
              : m.balance < 0
                ? 'Účty jsou dohromady v minusu. '
                : 'Na účtech teď nic není. '}
            {m.ready < 0
              ? `Na platby a běžné výdaje odhadem chybí ${formatMoney(-m.ready)}.`
              : m.safe < 0
                ? 'Platby jsou kryté, ale doporučená rezerva není celá. Nečekaný výdaj by šel z ní.'
                : 'Tolik můžeš utratit a pořád zaplatíš, co tě čeká, i s rezervou na slabší období.'}
          </p>
          <dl className="nd-facts">
            <div>
              <dt>Na účtech teď</dt>
              <dd>{formatMoney(m.balance)}</dd>
            </div>
            <div>
              <dt>Hned, bez ohrožení plateb</dt>
              <dd>{formatMoney(Math.max(0, m.ready))}</dd>
            </div>
            {monthly !== null && (
              <div>
                <dt>Dlouhodobě měsíčně zbývá</dt>
                <dd className={monthly < 0 ? 'nd-warning' : undefined}>{formatMoney(monthly)}</dd>
              </div>
            )}
            {weeks !== null && (
              <div>
                <dt>Bez příjmu by peníze vystačily</dt>
                <dd>{weeks >= 1 ? `asi na ${countLabel(weeks, 'týden', 'týdny', 'týdnů')}` : 'ani ne na týden'}</dd>
              </div>
            )}
          </dl>
        </div>
        <div>
          <MoneyBreakdown money={m} />
          {m.items.length > 0 && (
            <details className="nd-more">
              <summary>Co se blíží ({m.items.length})</summary>
              <ul className="nd-rows">
                {m.items.map((i) => {
                  const Icon = KIND[i.kind].icon;
                  return (
                    <li key={`${i.kind}${i.id}`}>
                      <Link className="nd-row" to={`/finance/zaznam/${i.id}`}>
                        <span className="nd-row__icon nd-row__icon--orange" aria-hidden>
                          <Icon size={17} />
                        </span>
                        <span className="nd-row__text">
                          <strong>{i.title}</strong>
                          <span className={i.due_on < f.today ? 'nd-danger' : undefined}>
                            {KIND[i.kind].label}, {i.due_on < f.today ? `po splatnosti od ${formatDate(i.due_on)}` : formatDay(i.due_on)}
                          </span>
                        </span>
                        <span className="nd-row__amount">{formatMoney(i.amount)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </div>
      </div>
      <p className="nd-small nd-muted">
        Odhad.{' '}
        {m.daily === null
          ? 'Záznamů je zatím málo, běžné výdaje v něm chybí. Po týdnu zapisování bude přesnější.'
          : `Běžné výdaje počítám jako průměr ${formatMoney(m.daily)} na den za posledních ${countLabel(m.days!, 'den', 'dny', 'dní')}, bez pravidelných plateb a mimořádných výdajů.`}{' '}
        Příjem, který ještě nepřišel, nezapočítávám.
      </p>
    </Card>
  );
}

function Pace({ facts: f }: { facts: MyGuruFacts }) {
  const p = f.pace;
  const total = p.spent + p.planned + p.rest;
  const whole = f.months.filter((m) => m.whole).slice(-3);
  const usual = whole.length ? roundMoney(whole.reduce((a, m) => a + m.expense, 0) / whole.length) : null;
  if (!p.spent && !p.planned) return null;
  return (
    <Card title={`Odhad do konce měsíce: ${formatMonthOf(f.today)}`} icon={<CalendarClock size={18} />} detailTo="/guru/rozbor" detailLabel="Rozbor">
      <table className="nd-breakdown">
        <tbody>
          <tr>
            <th scope="row">Už zaplaceno</th>
            <td>{formatMoney(p.spent)}</td>
          </tr>
          <tr>
            <th scope="row">Ještě naplánováno</th>
            <td>+{formatMoney(p.planned)}</td>
          </tr>
          <tr>
            <th scope="row">Běžné výdaje na {countLabel(p.left, 'den', 'dny', 'dní')}</th>
            <td>{p.daily === null ? 'málo dat' : `+${formatMoney(p.rest)}`}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Odhad výdajů za měsíc</th>
            <td>{formatMoney(total)}</td>
          </tr>
        </tfoot>
      </table>
      {usual !== null && usual > 0 && (
        <p className="nd-small nd-muted">
          Poslední {countLabel(whole.length, 'celý měsíc', 'celé měsíce', 'celých měsíců')} to bylo průměrně {formatMoney(usual)}.
        </p>
      )}
    </Card>
  );
}
