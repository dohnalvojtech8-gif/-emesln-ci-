import { Ban, ListPlus, Receipt } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMemberName } from '../../api/hooks';
import { cancelPurchase, useListActions, usePurchase } from '../../api/shopping';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { DetailBar } from '../../chat/DetailBar';
import { Button, Card, ErrorState, FormField, LoadingState, Pill } from '../../components';
import { Facts } from '../../evidence/PhotoCard';
import { Attachments } from '../../files/Attachments';
import { FormModal } from '../../finance/FormModal';
import { useAction } from '../../hooks/useAction';
import { useToast } from '../../hooks/useToast';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

export function PurchasePage() {
  const { id = '' } = useParams();
  const user = useCurrentUser();
  const household = useHousehold();
  const nameOf = useMemberName();
  const toast = useToast();
  const query = usePurchase(id);
  const { busy, run } = useAction();
  const shared = query.data?.household_id != null;
  const actions = useListActions(shared);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  if (query.isPending) return <LoadingState rows={6} />;
  if (query.isError) return <ErrorState error={query.error} title="Nákup se nepodařilo otevřít" onRetry={() => void query.refetch()} />;
  const p = query.data;
  const priced = p.items.reduce((a, i) => a + (i.price ?? 0), 0);
  const canCancel = p.status === 'done' && (!shared || p.bought_by === user.id || household.role === 'admin');
  return (
    <>
      <DetailBar to="/evidence" back="Zpět na nákupy" record={{ link: `/evidence/nakup/${p.id}`, title: p.title }} />
      <Card>
        <div className="nd-detail-head">
          <div>
            <h2 className="nd-detail-head__title">{p.title}</h2>
            <div className="nd-detail-head__amount">
              {p.total !== null && <strong>{formatMoney(p.total)}</strong>}
              {p.status === 'cancelled' ? <Pill tone="danger">Zrušeno</Pill> : <Pill tone="success">Koupeno</Pill>}
              {shared && <Pill tone="violet">Společný</Pill>}
            </div>
          </div>
          <div className="nd-actions">
            {p.transaction_id && (
              <Link to={`/finance/zaznam/${p.transaction_id}`} className="nd-btn nd-btn--primary">
                <Receipt size={16} aria-hidden /> {shared ? 'Podíly a platba' : 'Otevřít výdaj'}
              </Link>
            )}
            {canCancel && (
              <Button variant="danger" icon={<Ban size={16} />} onClick={() => setCancelling(true)}>
                Zrušit nákup
              </Button>
            )}
          </div>
        </div>
        <Facts
          list={[
            ['Datum', p.bought_on && formatDate(p.bought_on)],
            ['Obchod', p.shop],
            ['Nákup zařídil', nameOf(p.bought_by)],
            ['Poznámka', p.note],
          ]}
        />
      </Card>
      {p.items.length > 0 && (
        <Card
          title="Položky"
          actions={
            <Button
              icon={<ListPlus size={16} />}
              onClick={() => {
                void actions.add(p.items.map((i) => ({ name: i.name, quantity: i.quantity, price: i.price }))).then((ok) => ok && toast('Položky jsou zase na seznamu.', 'success'));
              }}
            >
              Koupit znovu
            </Button>
          }
        >
          <ul className="nd-rows">
            {p.items.map((i) => (
              <li key={i.id} className="nd-row">
                <span className="nd-row__text">
                  <strong>{i.name}</strong>
                  <span>{[i.quantity, i.for_user_id && `pro: ${nameOf(i.for_user_id)}`].filter(Boolean).join(' · ')}</span>
                </span>
                {i.price !== null && <strong className="nd-row__amount">{formatMoney(i.price)}</strong>}
              </li>
            ))}
          </ul>
          {p.total !== null && priced > 0 && priced !== p.total && (
            <p className="nd-sumline">
              <span>Součet cen položek</span>
              <span>{formatMoney(priced)}</span>
            </p>
          )}
        </Card>
      )}
      {/* Účtenka patří k výdaji, aby byla vidět i ve financích. */}
      {p.transaction_id ? (
        <Attachments entity="transaction" id={p.transaction_id} kind="receipt" title="Účtenka" canAdd={p.status === 'done'} />
      ) : (
        <Attachments entity="purchase" id={p.id} kind="receipt" title="Účtenka" canAdd={p.status === 'done'} />
      )}
      {cancelling && (
        <FormModal
          title="Zrušit nákup?"
          submit="Zrušit nákup"
          danger
          busy={busy}
          error={null}
          onSubmit={() => void run(() => cancelPurchase(p.id, reason.trim() || 'Zrušený nákup'), 'Nákup je zrušený.').then((ok) => ok && setCancelling(false))}
          onClose={() => setCancelling(false)}
        >
          <p>{p.transaction_id ? 'Stornuje se i výdaj a příspěvky, které k nákupu patří. V historii zůstanou.' : 'Nákup zůstane v historii jako zrušený.'}</p>
          <FormField label="Důvod (nepovinné)" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </FormModal>
      )}
    </>
  );
}
