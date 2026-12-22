import { Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Goal, GoalWithPhoto } from '../api/goals';
import { Pill } from '../components';
import { Progress } from '../finance/ShareRows';
import { countLabel, diffDays, formatDate, todayISO } from '../lib/dates';
import { formatMoney } from '../lib/money';

/** Kolik měsíčně odkládat, aby se cíl stihl. Přesný výpočet ze zbývající částky a počtu měsíců do termínu. */
export function monthlyNeed(g: Pick<Goal, 'target' | 'saved' | 'deadline' | 'status'>, today = todayISO()): { months: number; amount: number } | null {
  const left = g.target - g.saved;
  if (!g.deadline || g.status !== 'active' || left <= 0 || g.deadline <= today) return null;
  const [y1, m1] = today.split('-').map(Number) as [number, number];
  const [y2, m2] = g.deadline.split('-').map(Number) as [number, number];
  const months = Math.max(1, (y2 - y1) * 12 + m2 - m1);
  return { months, amount: Math.ceil(left / months / 100) * 100 };
}

export const percent = (g: Pick<Goal, 'target' | 'saved'>) => Math.min(100, Math.floor((g.saved / g.target) * 100));

export function GoalPill({ goal: g }: { goal: Goal }) {
  if (g.status === 'done') return <Pill tone="success">Dokončeno</Pill>;
  if (g.status === 'cancelled') return <Pill tone="danger">Zrušeno</Pill>;
  if (g.saved >= g.target) return <Pill tone="success">Splněno</Pill>;
  if (g.deadline && g.deadline < todayISO()) return <Pill tone="orange">Po termínu</Pill>;
  return g.household_id ? <Pill tone="violet">Společný</Pill> : <Pill tone="blue">Osobní</Pill>;
}

export function GoalCard({ goal: g }: { goal: GoalWithPhoto }) {
  const left = g.deadline ? diffDays(todayISO(), g.deadline) : null;
  return (
    <Link to={`/cile/${g.id}`} className="nd-goal">
      <span className="nd-goal__photo">{g.photo?.url ? <img src={g.photo.url} alt="" loading="lazy" /> : <Target size={30} aria-hidden />}</span>
      <span className="nd-goal__body">
        <span className="nd-goal__head">
          <strong>{g.title}</strong>
          <GoalPill goal={g} />
        </span>
        <span className="nd-goal__sum">
          <strong>{formatMoney(g.saved)}</strong> z {formatMoney(g.target)}
        </span>
        <Progress value={g.saved} max={g.target} label={`${g.title}: uloženo ${percent(g)} %`} />
        <span className="nd-muted nd-small">
          {percent(g)} %{g.deadline && ` · do ${formatDate(g.deadline)}`}
          {left !== null && left > 0 && left <= 60 && g.status === 'active' && `, ${countLabel(left, 'den', 'dny', 'dní')}`}
        </span>
      </span>
    </Link>
  );
}
