import { CalendarDays, CalendarPlus, CheckCircle2, CircleAlert, HandCoins, Receipt, Vote, Wrench } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCalendar } from '../../api/calendar';
import { useRepairs } from '../../api/evidence';
import { awaitsVote, pendingTerms, useMyShares, useRecurring, useUpcoming } from '../../api/finance';
import { useMemberName } from '../../api/hooks';
import { useCurrentUser } from '../../auth/AuthContext';
import { ItemRow } from '../../calendar/ItemRow';
import { toneOf } from '../../calendar/kinds';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { repeatLabel } from '../../finance/RepeatField';
import { byDay } from '../../lib/calendar';
import { addDays, dueLabel, formatDay, formatWeekday, todayISO, weekDays } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

interface Todo {
  id: string;
  icon: ReactNode;
  tone: string;
  title: string;
  detail: string;
  late: boolean;
  /** Podle čeho se řadí: nejdřív to, co už mělo být hotové. */
  order: string;
  button: string;
  run: () => void;
}

const SOON = 14;
const MAX = 5;

export function TodoCard() {
  const user = useCurrentUser();
  const nameOf = useMemberName();
  const open = useOpenAction();
  const navigate = useNavigate();
  const shares = useMyShares(user.id);
  const recurring = useRecurring();
  const upcoming = useUpcoming();
  const repairs = useRepairs();
  const [all, setAll] = useState(false);
  const today = todayISO();
  const soon = addDays(today, SOON);

  const todos: Todo[] = [];
  for (const s of shares.data ?? []) {
    if (s.due_on && s.due_on > soon) continue;
    todos.push({
      id: `s${s.transaction_id}`,
      icon: <HandCoins size={17} />,
      tone: 'orange',
      title: `Zaplatit podíl: ${s.title}, ${formatMoney(s.amount - s.paid)}`,
      detail: s.bill_status === 'done' ? `Už uhrazeno, peníze patří: ${nameOf(s.paid_by)}` : s.due_on ? dueLabel(s.due_on) : 'Bez splatnosti',
      late: s.status === 'overdue',
      order: s.due_on ?? today,
      button: 'Zaplatit',
      run: () => open({ kind: 'contribute', share: s }),
    });
  }
  const owing = new Set(shares.data?.map((s) => s.transaction_id));
  for (const t of upcoming.data ?? []) {
    // Celou fakturu připomeneme, až když je vlastní podíl vyřízený. Cizí osobní platby nikdy.
    if (t.due_on! > soon || owing.has(t.id) || (t.household_id === null && t.owner_id !== user.id)) continue;
    const income = t.bucket === 'income';
    todos.push({
      id: t.id,
      icon: <Receipt size={17} />,
      tone: income ? 'green' : 'blue',
      title: `${income ? 'Má přijít' : t.household_id ? 'Uhradit celou platbu' : 'Zaplatit'}: ${t.title}, ${formatMoney(t.amount)}`,
      detail: income ? formatDay(t.due_on!) : dueLabel(t.due_on!),
      late: t.due_on! < today,
      order: t.due_on!,
      button: income ? 'Přišlo' : 'Zaplaceno',
      run: () => open({ kind: 'pay', transaction: t }),
    });
  }
  for (const p of recurring.data ?? []) {
    const terms = pendingTerms(p);
    if (!terms || !awaitsVote(p, user.id)) continue;
    todos.push({
      id: p.id,
      icon: <Vote size={17} />,
      tone: 'violet',
      title: `Schválit návrh: ${terms.title}`,
      detail: `Navrhuje ${nameOf(terms.proposed_by)}, ${formatMoney(terms.amount)} ${repeatLabel(terms.unit, terms.every).toLowerCase()}`,
      late: false,
      order: today,
      button: 'Otevřít',
      run: () => navigate(`/finance/pravidelne/${p.id}`),
    });
  }
  for (const r of repairs.data ?? []) {
    const active = r.status === 'planned' || r.status === 'working';
    if (!active || r.responsible_id !== user.id || (r.planned_on && r.planned_on > soon)) continue;
    todos.push({
      id: r.id,
      icon: <Wrench size={17} />,
      tone: 'blue',
      title: `Zařídit opravu: ${r.title}`,
      detail: r.planned_on ? formatDay(r.planned_on) : 'Bez termínu',
      late: r.planned_on !== null && r.planned_on < today,
      order: r.planned_on ?? soon,
      button: 'Otevřít',
      run: () => navigate(`/evidence/opravy/${r.id}`),
    });
  }
  todos.sort((a, b) => a.order.localeCompare(b.order));
  const queries = [shares, recurring, upcoming, repairs];
  const failed = queries.find((q) => q.isError);
  const loading = queries.some((q) => q.isPending);

  return (
    <Card title="Co je potřeba udělat" icon={<CircleAlert size={18} />}>
      {failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : loading ? (
        <LoadingState rows={3} />
      ) : !todos.length ? (
        <EmptyState icon={<CheckCircle2 size={20} />} title="Všechno je hotové" text="V nejbližších dnech na tebe nic nečeká." />
      ) : (
        <ul className="nd-rows">
          {todos.slice(0, all ? undefined : MAX).map((t) => (
            <li key={t.id} className="nd-row">
              <span className={`nd-row__icon nd-row__icon--${t.late ? 'red' : t.tone}`} aria-hidden>
                {t.icon}
              </span>
              <span className="nd-row__text nd-row__text--wrap">
                <strong>{t.title}</strong>
                <span className={t.late ? 'nd-danger' : undefined}>{t.detail}</span>
              </span>
              <Button onClick={t.run}>{t.button}</Button>
            </li>
          ))}
        </ul>
      )}
      {todos.length > MAX && !all && <Button onClick={() => setAll(true)}>Ukázat všech {todos.length}</Button>}
    </Card>
  );
}

/** Tento týden: barevné dny a nejbližší události i platby. Celý kalendář se otevře z hlavičky. */
export function WeekCard() {
  const today = todayISO();
  const open = useOpenAction();
  const [picked, setPicked] = useState<string | null>(null);
  const week = weekDays(today);
  // Ke konci týdne sahá výhled dál, aby karta ukazovala i nejbližší dny.
  const to = addDays(today, 14);
  const calendar = useCalendar(week[0]!, to);
  const items = calendar.data ?? [];
  const days = byDay(items, week[0]!, to);
  const shown = picked ? (days.get(picked) ?? []) : items.filter((i) => i.end_day >= today).sort((a, b) => a.day.localeCompare(b.day) || (a.start_time ?? '').localeCompare(b.start_time ?? ''));
  return (
    <Card title="Tento týden" icon={<CalendarDays size={18} />} detailTo="/kalendar" detailLabel="Kalendář">
      <div className="nd-week">
        {week.map((d) => {
          const on = days.get(d) ?? [];
          return (
            <button key={d} type="button" className={d === today ? 'nd-week__today' : undefined} aria-pressed={picked === d} aria-label={`${formatDay(d)}, položek: ${on.length}`} onClick={() => setPicked(picked === d ? null : d)}>
              <span>{formatWeekday(d)}</span>
              <strong>{Number(d.slice(8))}</strong>
              <span className="nd-week__dots">
                {on.slice(0, 3).map((i) => (
                  <i key={`${i.source}${i.id}`} className={`nd-dot nd-dot--${toneOf(i)}`} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      {calendar.isError && <ErrorState error={calendar.error} onRetry={() => void calendar.refetch()} />}
      {calendar.isPending && <LoadingState rows={2} />}
      {calendar.data && !shown.length && <p className="nd-muted nd-small">{picked ? 'Na tenhle den nic není.' : 'V nejbližších dnech nic není.'}</p>}
      <ul className="nd-rows">
        {shown.slice(0, 5).map((i) => (
          <li key={`${i.source}${i.id}${i.day}`}>
            <ItemRow item={i} day={picked ?? undefined} showDay={!picked} />
          </li>
        ))}
      </ul>
      {picked && (
        <Button icon={<CalendarPlus size={16} />} onClick={() => open({ kind: 'event', day: picked })}>
          Přidat událost
        </Button>
      )}
    </Card>
  );
}
