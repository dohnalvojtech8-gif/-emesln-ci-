import { Plus, Wrench } from 'lucide-react';
import { useState } from 'react';
import { REPAIR_STATES, useRepairs, type RepairState } from '../../api/evidence';
import { useMemberName } from '../../api/hooks';
import { Button, Card, EmptyState, ErrorState, LoadingState, Pill, Segmented } from '../../components';
import { REPAIR_TONES } from '../../evidence/icons';
import { PhotoCard } from '../../evidence/PhotoCard';
import { useOpenAction } from '../../finance/actions';
import { useMore } from '../../hooks/useMore';
import { formatDay } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

export function RepairsPage() {
  const open = useOpenAction();
  const nameOf = useMemberName();
  const repairs = useRepairs();
  const [view, setView] = useState<'open' | 'closed'>('open');
  const all = repairs.data ?? [];
  const isOpen = (s: string) => s === 'planned' || s === 'working';
  const shown = all
    .filter((r) => isOpen(r.status) === (view === 'open'))
    .sort((a, b) => (view === 'open' ? (a.planned_on ?? '9').localeCompare(b.planned_on ?? '9') : (b.done_on ?? '').localeCompare(a.done_on ?? '')));
  const [visible, more] = useMore(shown);
  const add = (
    <Button variant="primary" icon={<Plus size={16} />} onClick={() => open({ kind: 'repair' })}>
      Nová oprava
    </Button>
  );
  if (repairs.isPending) return <LoadingState rows={5} />;
  if (repairs.isError) return <ErrorState error={repairs.error} onRetry={() => void repairs.refetch()} />;
  if (!all.length)
    return (
      <Card>
        <EmptyState icon={<Wrench size={20} />} title="Nic k opravě" text="Vyfoť, co je potřeba opravit, a domluvte se, kdo to zařídí." action={add} />
      </Card>
    );
  return (
    <>
      <div className="nd-toolbar">
        <Segmented
          label="Které opravy"
          value={view}
          onChange={setView}
          options={[
            { value: 'open', label: `Otevřené (${all.filter((r) => isOpen(r.status)).length})` },
            { value: 'closed', label: 'Hotové a zrušené' },
          ]}
        />
        {add}
      </div>
      {!shown.length && <p className="nd-muted">{view === 'open' ? 'Všechno je opravené.' : 'Zatím nic hotového.'}</p>}
      <div className="nd-goals">
        {visible.map((r) => (
          <PhotoCard key={r.id} to={`/evidence/opravy/${r.id}`} url={r.photo?.url} icon={Wrench} title={r.title} badge={<Pill tone={REPAIR_TONES[r.status as RepairState]}>{REPAIR_STATES[r.status as RepairState]}</Pill>}>
            <span className="nd-muted nd-small">
              {[(r.done_on ?? r.planned_on) ? formatDay((r.done_on ?? r.planned_on)!) : 'Bez termínu', r.responsible_id && nameOf(r.responsible_id), r.place].filter(Boolean).join(' · ')}
            </span>
            {r.cost !== null && <span className="nd-goal__sum">{formatMoney(r.cost)}</span>}
          </PhotoCard>
        ))}
      </div>
      {more}
    </>
  );
}
