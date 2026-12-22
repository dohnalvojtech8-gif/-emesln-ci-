import { Plus, Target } from 'lucide-react';
import { useState } from 'react';
import { useGoals, type GoalWithPhoto } from '../../api/goals';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, EmptyState, ErrorState, LoadingState } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { GoalCard } from '../../goals/GoalCard';

export function GoalsPage() {
  const user = useCurrentUser();
  const open = useOpenAction();
  const goals = useGoals();
  const [closed, setClosed] = useState(false);
  const all = goals.data ?? [];
  const active = all.filter((g) => g.status === 'active');
  const finished = all.filter((g) => g.status !== 'active');
  const groups: [string, GoalWithPhoto[]][] = [
    ['Společné', active.filter((g) => g.household_id)],
    ['Moje', active.filter((g) => !g.household_id && g.owner_id === user.id)],
    ['Cíle ostatních', active.filter((g) => !g.household_id && g.owner_id !== user.id)],
    ['Uzavřené', closed ? finished : []],
  ];
  const create = (
    <Button variant="primary" icon={<Plus size={16} />} onClick={() => open({ kind: 'goal' })}>
      Nový cíl
    </Button>
  );
  return (
    <div className="nd-page">
      <div className="nd-toolbar">
        <p className="nd-muted nd-small">Peníze odložené na cíl nejsou výdaj, do výdajů se nepočítají.</p>
        {all.length > 0 && create}
      </div>
      {goals.isPending && <LoadingState rows={5} />}
      {goals.isError && <ErrorState error={goals.error} onRetry={() => void goals.refetch()} />}
      {goals.data && !all.length && <EmptyState icon={<Target size={20} />} title="Zatím žádný cíl" text="Založ rezervu, dovolenou nebo třeba nové auto a sleduj, jak se plní." action={create} />}
      {groups.map(([label, list]) =>
        list.length ? (
          <section key={label} className="nd-section" aria-label={label}>
            <h2 className="nd-section__title">{label}</h2>
            <div className="nd-goals">
              {list.map((g) => (
                <GoalCard key={g.id} goal={g} />
              ))}
            </div>
          </section>
        ) : null,
      )}
      {finished.length > 0 && (
        <button type="button" className="nd-link" onClick={() => setClosed((c) => !c)}>
          {closed ? 'Skrýt uzavřené cíle' : `Ukázat uzavřené cíle (${finished.length})`}
        </button>
      )}
    </div>
  );
}
