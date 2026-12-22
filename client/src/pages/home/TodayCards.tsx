import { CalendarDays, CheckCircle2, CircleAlert, HandCoins, Receipt, Vote } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { awaitsVote, pendingTerms, useCategories, useMyShares, useRecurring, useUpcoming, type Transaction } from '../../api/finance';
import { useMemberName } from '../../api/hooks';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { repeatLabel } from '../../finance/RecurringForm';
import { CategoryIcon, MoneyText } from '../../finance/TransactionRow';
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
  todos.sort((a, b) => a.order.localeCompare(b.order));
  const queries = [shares, recurring, upcoming];
  const failed = queries.find((q) => q.isError);
  const loading = queries.some((q) => q.isPending);

  return (
    <Card title="Co je potřeba udělat" icon={<CircleAlert size={18} />} detailTo={todos.length > MAX ? '/finance/spolecne' : undefined} detailLabel={`Všech ${todos.length}`}>
      {failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : loading ? (
        <LoadingState rows={3} />
      ) : !todos.length ? (
        <EmptyState icon={<CheckCircle2 size={20} />} title="Všechno je hotové" text="V nejbližších dnech na tebe nic nečeká." />
      ) : (
        <ul className="nd-rows">
          {todos.slice(0, MAX).map((t) => (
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
    </Card>
  );
}

const dot = (t: Transaction) => (t.bucket === 'income' ? 'green' : t.household_id ? 'orange' : 'blue');

export function WeekCard() {
  const user = useCurrentUser();
  const today = todayISO();
  const [picked, setPicked] = useState<string | null>(null);
  const categories = useCategories().data ?? [];
  const upcoming = useUpcoming();
  const days = weekDays(today);
  const items = (upcoming.data ?? []).filter((t) => t.due_on! >= days[0]! && t.due_on! <= days[6]! && (t.household_id !== null || t.owner_id === user.id));
  const shown = picked ? items.filter((t) => t.due_on === picked) : items;
  return (
    <Card title="Tento týden" icon={<CalendarDays size={18} />}>
      <div className="nd-week">
        {days.map((d) => {
          const on = items.filter((t) => t.due_on === d);
          return (
            <button key={d} type="button" className={d === today ? 'nd-week__today' : undefined} aria-pressed={picked === d} aria-label={`${formatDay(d)}, plateb: ${on.length}`} onClick={() => setPicked(picked === d ? null : d)}>
              <span>{formatWeekday(d)}</span>
              <strong>{Number(d.slice(8))}</strong>
              <span className="nd-week__dots">
                {on.slice(0, 3).map((t) => (
                  <i key={t.id} className={`nd-dot nd-dot--${dot(t)}`} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      {upcoming.isError && <ErrorState error={upcoming.error} onRetry={() => void upcoming.refetch()} />}
      {upcoming.isPending && <LoadingState rows={2} />}
      {upcoming.data && !shown.length && <p className="nd-muted nd-small">{picked ? 'Na tenhle den nic není.' : 'Tento týden nemá nic splatnost.'}</p>}
      <ul className="nd-rows">
        {shown.slice(0, 6).map((t) => (
          <li key={t.id}>
            <Link to={`/finance/zaznam/${t.id}`} className="nd-row">
              <CategoryIcon category={categories.find((c) => c.id === t.category_id)} tone={dot(t)} />
              <span className="nd-row__text">
                <strong>{t.title}</strong>
                <span>{formatDay(t.due_on!)}</span>
              </span>
              <MoneyText transaction={t} />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
