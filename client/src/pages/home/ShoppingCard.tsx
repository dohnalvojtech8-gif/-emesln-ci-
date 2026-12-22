import { ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useShoppingList } from '../../api/shopping';
import { Card, ErrorState, LoadingState } from '../../components';
import { countLabel } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { listSum } from '../../lib/shopping';

/** Společný nákupní seznam na hlavní stránce. Klepnutím se otevře celý. */
export function ShoppingCard() {
  const list = useShoppingList(true);
  const waiting = (list.data?.items ?? []).filter((i) => !i.bought);
  const { all } = listSum(waiting);
  return (
    <Card title="Nákup" icon={<ShoppingCart size={18} />} detailTo="/nakup" detailLabel="Otevřít seznam">
      {list.isPending && <LoadingState rows={2} />}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.data &&
        (waiting.length ? (
          <Link to="/nakup" className="nd-shopcard">
            <strong>
              {countLabel(waiting.length, 'položka', 'položky', 'položek')}
              {all > 0 && `, asi ${formatMoney(all)}`}
            </strong>
            <span className="nd-muted">
              {waiting
                .slice(0, 6)
                .map((i) => i.name)
                .join(', ')}
              {waiting.length > 6 && ` a další ${waiting.length - 6}`}
            </span>
          </Link>
        ) : (
          <p className="nd-muted nd-small">Na seznamu nic není.</p>
        ))}
    </Card>
  );
}
