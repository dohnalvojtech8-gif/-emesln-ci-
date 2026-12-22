import { ArrowLeftRight, HandCoins, Landmark, Pencil, PiggyBank, Plus, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ACCOUNT_LABELS, useAccounts, useDebts } from '../../api/finance';
import { useMemberName } from '../../api/hooks';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Card, EmptyState, ErrorState, IconButton, LoadingState } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { Progress } from '../../finance/ShareRows';
import { dueLabel } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

const ICONS: Record<string, typeof Wallet> = { bank: Landmark, cash: Wallet, savings: PiggyBank, other: Wallet };
const DEBT_LABELS: Record<string, string> = { loan: 'Dlužím', liability: 'Dlužím', receivable: 'Dluží mi' };

export function AccountsPage() {
  const user = useCurrentUser();
  const nameOf = useMemberName();
  const open = useOpenAction();
  const accounts = useAccounts();
  const debts = useDebts();
  const own = accounts.data?.filter((a) => a.owner_id === user.id) ?? [];
  const left = (d: { amount: number; repaid: number }) => d.amount - d.repaid;
  return (
    <>
      <Card
        title="Účty"
        icon={<Landmark size={18} />}
        actions={
          <span className="nd-actions">
            {own.length > 1 && (
              <Button icon={<ArrowLeftRight size={16} />} onClick={() => open({ kind: 'transfer' })}>
                Převod
              </Button>
            )}
            <Button icon={<Plus size={16} />} onClick={() => open({ kind: 'account' })}>
              Nový účet
            </Button>
          </span>
        }
      >
        {accounts.isPending && <LoadingState rows={3} />}
        {accounts.isError && <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />}
        {accounts.data?.length === 0 && <EmptyState title="Zatím žádný účet" text="Účty jsou nepovinné. Když u plateb vybereš účet, aplikace počítá jeho zůstatek." />}
        <ul className="nd-rows">
          {accounts.data?.map((a) => {
            const Icon = ICONS[a.kind] ?? Wallet;
            return (
              <li key={a.id} className="nd-row">
                <span className="nd-row__icon" aria-hidden>
                  <Icon size={17} />
                </span>
                <span className="nd-row__text">
                  <strong>{a.name}</strong>
                  <span>{a.owner_id === user.id ? ACCOUNT_LABELS[a.kind] : nameOf(a.owner_id)}</span>
                </span>
                <strong className={a.balance < 0 ? 'nd-danger' : undefined}>{formatMoney(a.balance)}</strong>
                {a.owner_id === user.id && <IconButton variant="ghost" label={`Upravit účet ${a.name}`} icon={<Pencil size={16} />} onClick={() => open({ kind: 'account', edit: a })} />}
              </li>
            );
          })}
        </ul>
        {own.length > 1 && (
          <p className="nd-sumline">
            <span>Moje účty celkem</span>
            <strong>{formatMoney(own.reduce((s, a) => s + a.balance, 0))}</strong>
          </p>
        )}
      </Card>
      <Card
        title="Dluhy a půjčky"
        icon={<HandCoins size={18} />}
        actions={
          <Button icon={<Plus size={16} />} onClick={() => open({ kind: 'debt' })}>
            Zapsat
          </Button>
        }
      >
        {debts.isPending && <LoadingState rows={2} />}
        {debts.isError && <ErrorState error={debts.error} onRetry={() => void debts.refetch()} />}
        {debts.data?.length === 0 && <EmptyState title="Žádné dluhy" text="Tady uvidíš, co dlužíš ty a co kdo dluží tobě." />}
        <ul className="nd-rows">
          {debts.data?.map((d) => (
            <li key={d.id}>
              <Link to={`/finance/zaznam/${d.id}`} className={`nd-row${left(d) === 0 ? ' nd-row--cancelled' : ''}`}>
                <span className="nd-row__text">
                  <strong>{d.title}</strong>
                  <span>
                    {d.owner_id === user.id ? DEBT_LABELS[d.type] : `Zápis: ${nameOf(d.owner_id)}`}
                    {left(d) === 0 ? ' · splaceno' : d.due_on ? ` · ${dueLabel(d.due_on).toLowerCase()}` : ''}
                  </span>
                  <Progress value={d.repaid} max={d.amount} label={`${d.title}: splaceno`} />
                </span>
                <span className="nd-row__end">
                  <strong>{formatMoney(left(d))}</strong>
                  <span className="nd-muted nd-small">z {formatMoney(d.amount)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
