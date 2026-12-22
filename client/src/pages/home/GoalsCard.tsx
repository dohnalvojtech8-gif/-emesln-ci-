import { Target } from 'lucide-react';
import { useGoals } from '../../api/goals';
import { useCurrentUser } from '../../auth/AuthContext';
import { Card } from '../../components';
import { GoalCard } from '../../goals/GoalCard';

/** Rozdělané cíle: společné a vlastní, nejdřív ty s nejbližším termínem. Bez cílů se karta neukazuje. */
export function GoalsCard() {
  const user = useCurrentUser();
  const goals = (useGoals().data ?? []).filter((g) => g.status === 'active' && (g.household_id || g.owner_id === user.id));
  if (!goals.length) return null;
  const shown = [...goals].sort((a, b) => (a.deadline ?? '9').localeCompare(b.deadline ?? '9')).slice(0, 2);
  return (
    <Card title="Cíle" icon={<Target size={18} />} detailTo="/cile" detailLabel={goals.length > 2 ? `Všech ${goals.length}` : 'Všechny cíle'}>
      <div className="nd-goals">
        {shown.map((g) => (
          <GoalCard key={g.id} goal={g} />
        ))}
      </div>
    </Card>
  );
}
