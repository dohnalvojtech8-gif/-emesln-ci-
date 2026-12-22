import { Check, Pencil, Play, Receipt } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { patchRepair, REPAIR_STATES, useItems, useRepairs, type RepairState } from '../../api/evidence';
import { useAudit, useMemberName, useMembers } from '../../api/hooks';
import { VISIBILITY_LABELS } from '../../api/types';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { DetailBar } from '../../chat/DetailBar';
import { ActivityTimeline, Button, Card, EmptyState, ErrorState, LoadingState, Pill } from '../../components';
import { REPAIR_TONES } from '../../evidence/icons';
import { Facts } from '../../evidence/PhotoCard';
import { Attachments } from '../../files/Attachments';
import { useOpenAction } from '../../finance/actions';
import { useAction } from '../../hooks/useAction';
import { formatDate, todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

export function RepairPage() {
  const { id = '' } = useParams();
  const user = useCurrentUser();
  const household = useHousehold();
  const nameOf = useMemberName();
  const members = useMembers().data ?? [];
  const open = useOpenAction();
  const { busy, run } = useAction();
  const repairs = useRepairs();
  const items = useItems().data;
  const audit = useAudit({ entityId: id, limit: 50 });
  if (repairs.isPending) return <LoadingState rows={6} />;
  if (repairs.isError) return <ErrorState error={repairs.error} onRetry={() => void repairs.refetch()} />;
  const r = repairs.data.find((x) => x.id === id);
  if (!r) return <EmptyState title="Oprava nebyla nalezena" action={<Link className="nd-link" to="/evidence/opravy">Zpět na opravy</Link>} />;
  const canEdit = r.owner_id === user.id || r.responsible_id === user.id || (r.household_id !== null && household.role === 'admin');
  const item = items?.find((i) => i.id === r.item_id);
  const active = r.status === 'planned' || r.status === 'working';
  return (
    <>
      <DetailBar to="/evidence/opravy" back="Zpět na opravy" record={{ link: `/evidence/opravy/${r.id}`, title: r.title }} />
      <Card>
        {r.photo?.url && <img className="nd-banner" src={r.photo.url} alt={r.title} />}
        <div className="nd-detail-head">
          <div>
            <h2 className="nd-detail-head__title">{r.title}</h2>
            <div className="nd-detail-head__amount">
              {r.cost !== null && <strong>{formatMoney(r.cost)}</strong>}
              <Pill tone={REPAIR_TONES[r.status as RepairState]}>{REPAIR_STATES[r.status as RepairState]}</Pill>
            </div>
          </div>
          {canEdit && (
            <div className="nd-actions">
              {active && (
                <Button variant="primary" loading={busy} icon={<Check size={16} />} onClick={() => void run(() => patchRepair(r.id, { status: 'done', done_on: todayISO() }), 'Oprava je hotová.')}>
                  Hotovo
                </Button>
              )}
              {r.status === 'planned' && (
                <Button loading={busy} icon={<Play size={16} />} onClick={() => void run(() => patchRepair(r.id, { status: 'working' }), 'Oprava běží.')}>
                  Začít
                </Button>
              )}
              {!r.transaction_id && r.status !== 'cancelled' && (
                <Button
                  icon={<Receipt size={16} />}
                  onClick={() =>
                    open({
                      kind: 'expense',
                      preset: { title: `Oprava: ${r.title}`.slice(0, 120), amount: r.cost, shared: r.household_id !== null },
                      onSaved: (transaction, amount) => patchRepair(r.id, { transaction_id: transaction, cost: amount }),
                    })
                  }
                >
                  Zapsat výdaj
                </Button>
              )}
              <Button icon={<Pencil size={16} />} onClick={() => open({ kind: 'repair', edit: r })}>
                Upravit
              </Button>
            </div>
          )}
        </div>
        <Facts
          list={[
            ['Termín', r.planned_on && formatDate(r.planned_on)],
            ['Hotovo', r.done_on && formatDate(r.done_on)],
            ['Na starosti', r.responsible_id && nameOf(r.responsible_id)],
            ['Místo', r.place],
            ['Materiál', r.material],
            ['Věc', item && <Link className="nd-link" to={`/evidence/majetek/${item.id}`}>{item.title}</Link>],
            ['Výdaj', r.transaction_id && <Link className="nd-link" to={`/finance/zaznam/${r.transaction_id}`}>Otevřít ve financích</Link>],
            ['Zápis', nameOf(r.owner_id)],
            ['Kdo to vidí', r.visibility === 'selected' ? [r.owner_id, ...r.allowed_user_ids].map(nameOf).join(', ') : r.visibility === 'shared' ? 'Celá domácnost' : VISIBILITY_LABELS[r.visibility]],
            ['Popis', r.note],
          ]}
        />
      </Card>
      <Attachments entity="repair" id={r.id} kind="photo" canAdd={canEdit} />
      {!!audit.data?.items.length && (
        <Card title="Historie opravy">
          <ActivityTimeline items={audit.data.items} members={members} details />
        </Card>
      )}
    </>
  );
}
