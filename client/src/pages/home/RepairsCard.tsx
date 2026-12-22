import { Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { REPAIR_STATES, useRepairs, type RepairState } from '../../api/evidence';
import { useMemberName } from '../../api/hooks';
import { useCurrentUser } from '../../auth/AuthContext';
import { Card, ErrorState, LoadingState } from '../../components';
import { formatDay } from '../../lib/dates';

/** Otevřené opravy s fotkou, nejdřív ty s nejbližším termínem. */
export function RepairsCard() {
  const user = useCurrentUser();
  const nameOf = useMemberName();
  const repairs = useRepairs();
  const open = (repairs.data ?? [])
    .filter((r) => (r.status === 'planned' || r.status === 'working') && (r.household_id !== null || r.owner_id === user.id || r.responsible_id === user.id))
    .sort((a, b) => (a.planned_on ?? '9').localeCompare(b.planned_on ?? '9'));
  return (
    <Card title="Opravy" icon={<Wrench size={18} />} detailTo="/evidence/opravy" detailLabel={open.length > 3 ? `Všech ${open.length}` : 'Všechny opravy'}>
      {repairs.isPending && <LoadingState rows={2} />}
      {repairs.isError && <ErrorState error={repairs.error} onRetry={() => void repairs.refetch()} />}
      {repairs.data && !open.length && <p className="nd-muted nd-small">Nic nečeká na opravu.</p>}
      <ul className="nd-rows">
        {open.slice(0, 3).map((r) => (
          <li key={r.id}>
            <Link to={`/evidence/opravy/${r.id}`} className="nd-row">
              <span className="nd-row__icon nd-row__icon--blue nd-row__photo" aria-hidden>
                {r.photo?.url ? <img src={r.photo.url} alt="" loading="lazy" /> : <Wrench size={17} />}
              </span>
              <span className="nd-row__text">
                <strong>{r.title}</strong>
                <span>{[r.planned_on ? formatDay(r.planned_on) : REPAIR_STATES[r.status as RepairState], r.responsible_id && nameOf(r.responsible_id)].filter(Boolean).join(' · ')}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
