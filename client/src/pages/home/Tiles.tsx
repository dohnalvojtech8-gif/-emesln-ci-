import { Settings2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHomeTiles } from '../../api/finance';
import { useHousehold } from '../../auth/AuthContext';
import { ErrorState, LoadingState } from '../../components';
import { Progress } from '../../finance/ShareRows';
import { categoryIcon } from '../../lib/icons';
import { formatMoney } from '../../lib/money';

/** Dlaždice společných výdajů: skutečně zaplaceno proti plánu. Klepnutím se otevřou konkrétní platby. */
export function HomeTiles({ month }: { month: string }) {
  const tiles = useHomeTiles(month);
  const admin = useHousehold().role === 'admin';
  if (tiles.isPending) return <LoadingState rows={3} />;
  if (tiles.isError) return <ErrorState error={tiles.error} onRetry={() => void tiles.refetch()} />;
  return (
    <div>
      <ul className="nd-tiles">
        {tiles.data.map((t) => {
          const Icon = categoryIcon(t.icon);
          const { paid, waiting, plan } = t.sum;
          const over = plan > 0 && paid > plan;
          return (
            <li key={t.id}>
              <Link to={`/finance?pohled=domacnost&dlazdice=${t.id}`} className={`nd-tile nd-tile--${t.color}`}>
                <span className="nd-tile__name">
                  <Icon size={16} aria-hidden />
                  {t.name}
                </span>
                <strong className="nd-tile__amount">{formatMoney(paid)}</strong>
                <span className={`nd-tile__note${over ? ' nd-danger' : ''}`}>
                  {over
                    ? `o ${formatMoney(paid - plan)} víc než plán`
                    : waiting > 0
                      ? `čeká ${formatMoney(waiting)}`
                      : plan === 0
                        ? 'zatím nic'
                        : paid >= plan
                          ? 'zaplaceno celé'
                          : `plán ${formatMoney(plan)}`}
                </span>
                <Progress value={paid} max={plan} label={`${t.name}: zaplaceno z plánu`} />
              </Link>
            </li>
          );
        })}
      </ul>
      {admin && (
        <Link to="/nastaveni?tab=finance" className="nd-link nd-small">
          <Settings2 size={14} /> Upravit dlaždice
        </Link>
      )}
    </div>
  );
}
