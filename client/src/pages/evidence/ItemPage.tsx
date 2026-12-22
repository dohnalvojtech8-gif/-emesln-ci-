import { Archive, Pencil, Plus, RotateCcw, Wrench } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CONDITIONS, ITEM_CATEGORIES, REPAIR_STATES, retireItem, useItems, useRepairs, type Condition, type ItemCategory, type RepairState } from '../../api/evidence';
import { useAudit, useMemberName, useMembers } from '../../api/hooks';
import { VISIBILITY_LABELS } from '../../api/types';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { DetailBar } from '../../chat/DetailBar';
import { ActivityTimeline, Button, Card, EmptyState, ErrorState, LoadingState, Pill } from '../../components';
import { Facts } from '../../evidence/PhotoCard';
import { Attachments } from '../../files/Attachments';
import { useOpenAction } from '../../finance/actions';
import { useAction } from '../../hooks/useAction';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

export function ItemPage() {
  const { id = '' } = useParams();
  const user = useCurrentUser();
  const household = useHousehold();
  const nameOf = useMemberName();
  const members = useMembers().data ?? [];
  const open = useOpenAction();
  const { busy, run } = useAction();
  const items = useItems();
  const repairs = (useRepairs().data ?? []).filter((r) => r.item_id === id && r.status !== 'cancelled');
  const audit = useAudit({ entityId: id, limit: 50 });
  if (items.isPending) return <LoadingState rows={6} />;
  if (items.isError) return <ErrorState error={items.error} onRetry={() => void items.refetch()} />;
  const i = items.data.find((x) => x.id === id);
  if (!i) return <EmptyState title="Věc nebyla nalezena" action={<Link className="nd-link" to="/evidence/majetek">Zpět na majetek</Link>} />;
  const canEdit = i.owner_id === user.id || (i.household_id !== null && household.role === 'admin');
  const spent = repairs.reduce((a, r) => a + (r.cost ?? 0), 0);
  return (
    <>
      <DetailBar to="/evidence/majetek" back="Zpět na majetek" record={{ link: `/evidence/majetek/${i.id}`, title: i.title }} />
      <Card>
        {i.photo?.url && <img className="nd-banner" src={i.photo.url} alt={i.title} />}
        <div className="nd-detail-head">
          <div>
            <h2 className="nd-detail-head__title">{i.title}</h2>
            <div className="nd-detail-head__amount">
              <Pill>{ITEM_CATEGORIES[i.category as ItemCategory]}</Pill>
              {i.household_id ? <Pill tone="violet">Společné</Pill> : <Pill tone="blue">Osobní</Pill>}
              {i.status !== 'owned' && <Pill tone="danger">{i.status === 'sold' ? 'Prodáno' : 'Vyřazeno'}</Pill>}
            </div>
          </div>
          {canEdit && (
            <div className="nd-actions">
              <Button icon={<Pencil size={16} />} onClick={() => open({ kind: 'item', edit: i })}>
                Upravit
              </Button>
              {i.status === 'owned' ? (
                <Button icon={<Archive size={16} />} onClick={() => open({ kind: 'retire', item: i })}>
                  Prodat nebo vyřadit
                </Button>
              ) : (
                <Button loading={busy} icon={<RotateCcw size={16} />} onClick={() => void run(() => retireItem(i.id, 'owned', null, null), 'Věc je zpátky v evidenci.')}>
                  Vrátit do evidence
                </Button>
              )}
            </div>
          )}
        </div>
        <Facts
          list={[
            ['Odhadovaná hodnota', i.estimated_value !== null && formatMoney(i.estimated_value)],
            ['Pořizovací cena', i.price !== null && formatMoney(i.price)],
            ['Pořízeno', i.bought_on && formatDate(i.bought_on)],
            ['Stav', CONDITIONS[i.condition as Condition]],
            ['Umístění', i.place],
            [i.status === 'sold' ? 'Prodáno' : 'Vyřazeno', i.gone_on && `${formatDate(i.gone_on)}${i.sold_price ? ` za ${formatMoney(i.sold_price)}` : ''}`],
            [i.household_id ? 'Zápis' : 'Vlastník', nameOf(i.owner_id)],
            ['Kdo to vidí', i.visibility === 'selected' ? [i.owner_id, ...i.allowed_user_ids].map(nameOf).join(', ') : i.visibility === 'shared' ? 'Celá domácnost' : VISIBILITY_LABELS[i.visibility]],
            ['Poznámka', i.note],
          ]}
        />
      </Card>
      <Attachments entity="item" id={i.id} kind="photo" show="photos" title="Fotky" canAdd={canEdit} />
      <Attachments entity="item" id={i.id} kind="warranty" show="documents" title="Záruky a doklady" canAdd={canEdit} />
      <Card
        title="Opravy"
        icon={<Wrench size={18} />}
        actions={
          <Button icon={<Plus size={16} />} onClick={() => open({ kind: 'repair', itemId: i.id })}>
            Přidat
          </Button>
        }
      >
        {!repairs.length && <p className="nd-muted nd-small">Zatím žádná oprava.</p>}
        <ul className="nd-rows">
          {repairs.map((r) => (
            <li key={r.id}>
              <Link to={`/evidence/opravy/${r.id}`} className="nd-row">
                <span className="nd-row__text">
                  <strong>{r.title}</strong>
                  <span>{[REPAIR_STATES[r.status as RepairState], (r.done_on ?? r.planned_on) && formatDate((r.done_on ?? r.planned_on)!)].filter(Boolean).join(' · ')}</span>
                </span>
                {r.cost !== null && <strong className="nd-row__amount">{formatMoney(r.cost)}</strong>}
              </Link>
            </li>
          ))}
        </ul>
        {spent > 0 && (
          <p className="nd-sumline">
            <span>Opravy celkem</span>
            <strong>{formatMoney(spent)}</strong>
          </p>
        )}
      </Card>
      {!!audit.data?.items.length && (
        <Card title="Historie">
          <ActivityTimeline items={audit.data.items} members={members} details />
        </Card>
      )}
    </>
  );
}
