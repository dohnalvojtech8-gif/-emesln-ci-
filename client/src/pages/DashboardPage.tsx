import { Activity } from 'lucide-react';
import { useAudit, useMembers } from '../api/hooks';
import { ActivityTimeline, Card, EmptyState, ErrorState, LoadingState } from '../components';
import { QUICK_ACTIONS, useQuickAction } from '../finance/actions';
import { todayISO } from '../lib/dates';
import { SharesCard } from './finance/SharedPage';
import { HomeCover } from './home/HomeCover';
import { InstallHint } from './home/InstallHint';
import { RepairsCard } from './home/RepairsCard';
import { SafeCard } from './home/SafeCard';
import { ShoppingCard } from './home/ShoppingCard';
import { HomeTiles } from './home/Tiles';
import { GoalsCard } from './home/GoalsCard';
import { TodoCard, WeekCard } from './home/TodayCards';

export function DashboardPage() {
  const launch = useQuickAction();
  const members = useMembers();
  const activity = useAudit({ scope: 'shared', limit: 6, page: 1 });
  const month = todayISO();
  return (
    <div className="nd-page">
      <HomeCover />
      <InstallHint />
      {/* Jen na počítači; na telefonu je stejná nabídka pod tlačítkem +. */}
      <div className="nd-quick" role="group" aria-label="Rychlé akce">
        {QUICK_ACTIONS.filter((a) => a.desktop).map((a) => (
          <button key={a.label} type="button" onClick={() => launch(a)}>
            <span>
              <a.icon size={20} aria-hidden />
            </span>
            {a.label}
          </button>
        ))}
      </div>

      <section className="nd-section" aria-labelledby="dnes">
        <h2 id="dnes" className="nd-section__title">
          Dnes
        </h2>
        <div className="nd-dashboard">
          <TodoCard />
          <WeekCard />
        </div>
      </section>

      <section className="nd-section" aria-labelledby="penize">
        <h2 id="penize" className="nd-section__title">
          Peníze
        </h2>
        <SafeCard />
        <HomeTiles month={month} />
        <SharesCard month={month} detailTo="/finance/spolecne" />
        <GoalsCard />
      </section>

      <section className="nd-section" aria-labelledby="domacnost">
        <h2 id="domacnost" className="nd-section__title">
          Domácnost
        </h2>
        <div className="nd-dashboard">
          <ShoppingCard />
          <RepairsCard />
        </div>
        <Card title="Co se změnilo" icon={<Activity size={18} />} detailTo="/historie" detailLabel="Celá historie">
          {activity.isPending && <LoadingState rows={5} />}
          {activity.isError && <ErrorState error={activity.error} onRetry={() => void activity.refetch()} />}
          {activity.data &&
            (activity.data.items.length ? (
              <ActivityTimeline items={activity.data.items} members={members.data ?? []} />
            ) : (
              <EmptyState title="Zatím žádné aktivity" text="Jakmile kdokoli něco změní, uvidíš to tady." />
            ))}
        </Card>
      </section>
    </div>
  );
}
