import { HandCoins, Receipt, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCategories, useOpenBills, useSettlement, useShareSummary } from '../../api/finance';
import { useMemberName, useMembers } from '../../api/hooks';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { Progress, ShareRow } from '../../finance/ShareRows';
import { CategoryIcon } from '../../finance/TransactionRow';
import { dueLabel, formatMonthOf, todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

/** Tabulka příspěvků členů za měsíc. */
export function SharesCard({ month, detailTo }: { month: string; detailTo?: string }) {
  const members = useMembers().data ?? [];
  const summary = useShareSummary(month);
  const rows = summary.data ?? [];
  const share = rows.reduce((a, r) => a + r.share, 0);
  const paid = rows.reduce((a, r) => a + r.paid, 0);
  // Členové domácnosti v pevném pořadí, na konci případní bývalí s nedoplatkem.
  const order = [...members.map((m) => m.id), ...rows.map((r) => r.user_id).filter((id) => !members.some((m) => m.id === id))];
  return (
    <Card title="Příspěvky členů" icon={<Users size={18} />} detailTo={detailTo}>
      {summary.isPending && <LoadingState rows={3} />}
      {summary.isError && <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />}
      {summary.data && !rows.length && <EmptyState title="Zatím není co dělit" text={`Pro ${formatMonthOf(month).toLowerCase()} nejsou žádné společné platby.`} />}
      {rows.length > 0 && (
        <>
          <ul className="nd-rows">
            {order.map((id) => {
              const r = rows.find((x) => x.user_id === id);
              if (!r) return null;
              return (
                <ShareRow
                  key={id}
                  member={members.find((m) => m.id === id)}
                  paid={r.paid}
                  amount={r.share}
                  status={r.paid >= r.share ? 'paid' : r.overdue > 0 ? 'overdue' : r.paid > 0 ? 'partial' : 'unpaid'}
                />
              );
            })}
          </ul>
          <p className="nd-sumline">
            <span>Celkem</span>
            <strong>
              {formatMoney(paid)} z {formatMoney(share)}
            </strong>
          </p>
        </>
      )}
    </Card>
  );
}

export function SharedPage() {
  const user = useCurrentUser();
  const nameOf = useMemberName();
  const open = useOpenAction();
  const bills = useOpenBills();
  const settlement = useSettlement();
  const categories = useCategories().data ?? [];
  return (
    <>
      <div className="nd-dashboard">
        <SharesCard month={todayISO()} />
        <Card title="Kdo komu dluží" icon={<HandCoins size={18} />}>
          {settlement.isPending && <LoadingState rows={2} />}
          {settlement.isError && <ErrorState error={settlement.error} onRetry={() => void settlement.refetch()} />}
          {settlement.data?.length === 0 && <EmptyState title="Vyrovnáno" text="Za zaplacené společné platby nikdo nikomu nic nedluží." />}
          <ul className="nd-rows">
            {settlement.data?.map((s) => (
              <li key={`${s.debtor}${s.creditor}`} className="nd-row">
                <span className="nd-row__text">
                  <strong>{s.debtor === user.id ? 'Dlužíš ty' : nameOf(s.debtor)}</strong>
                  <span>komu: {s.creditor === user.id ? 'tobě' : nameOf(s.creditor)}</span>
                </span>
                <strong className={s.debtor === user.id ? 'nd-danger' : s.creditor === user.id ? 'nd-success' : undefined}>{formatMoney(s.amount)}</strong>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card title="Otevřené společné platby" icon={<Receipt size={18} />} actions={<Button onClick={() => open({ kind: 'share' })}>Zaplatit podíl</Button>}>
        {bills.isPending && <LoadingState rows={4} />}
        {bills.isError && <ErrorState error={bills.error} onRetry={() => void bills.refetch()} />}
        {bills.data?.length === 0 && <EmptyState title="Všechno je zaplacené" text="Žádná společná platba teď nečeká na peníze." />}
        <ul className="nd-rows">
          {bills.data?.map((b) => (
            <li key={b.id}>
              <Link to={`/finance/zaznam/${b.id}`} className="nd-row">
                <CategoryIcon category={categories.find((c) => c.id === b.category_id)} tone={b.planned && b.due_on && b.due_on < todayISO() ? 'red' : b.planned ? 'orange' : undefined} />
                <span className="nd-row__text">
                  <strong>{b.title}</strong>
                  <span>
                    {b.planned ? (b.due_on ? dueLabel(b.due_on) : 'Nezaplaceno') : `Úhrada: ${nameOf(b.paid_by)}, chybí příspěvky`}
                    {' · vybráno '}
                    {formatMoney(b.collected)}
                  </span>
                  <Progress value={b.collected} max={b.amount} label={`${b.title}: vybráno`} />
                </span>
                <strong>{formatMoney(b.amount)}</strong>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
