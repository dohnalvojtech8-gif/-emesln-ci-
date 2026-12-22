import { Activity } from 'lucide-react';
import { useAudit, useMembers } from '../api/hooks';
import { useCurrentUser } from '../auth/AuthContext';
import { ActivityTimeline, Card, EmptyState, ErrorState, LoadingState } from '../components';
import { displayName, formatDateLong, formatMonth, greeting } from '../lib/format';

export function DashboardPage() {
  const user = useCurrentUser();
  const members = useMembers();
  const activity = useAudit({ scope: 'shared', limit: 8, page: 1 });

  return (
    <div className="nd-page">
      <section className="nd-welcome" aria-label="Uvítání">
        <div>
          <p className="nd-welcome__eyebrow">
            {formatMonth(new Date())} · {formatDateLong(new Date())}
          </p>
          <h2 className="nd-welcome__title">
            {greeting()}, {displayName(user)}
          </h2>
          <p className="nd-welcome__text">Tady máš přehled celé domácnosti.</p>
        </div>
      </section>

      <Card title="Poslední společné aktivity" icon={<Activity size={18} />} detailTo="/historie" detailLabel="Celá historie">
          {activity.isPending && <LoadingState rows={5} />}
          {activity.isError && <ErrorState error={activity.error} onRetry={() => void activity.refetch()} />}
          {activity.data &&
            (activity.data.items.length ? (
              <ActivityTimeline items={activity.data.items} members={members.data ?? []} />
            ) : (
              <EmptyState title="Zatím žádné aktivity" text="Jakmile kdokoli něco změní, uvidíte to tady." />
            ))}
      </Card>
    </div>
  );
}
