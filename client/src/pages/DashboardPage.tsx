import { Activity, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAudit, useMembers } from '../api/hooks';
import { PROFILE_SECTIONS, SECTION_LABELS, VISIBILITY_LABELS } from '../api/types';
import { useCurrentUser } from '../auth/AuthContext';
import { ActivityTimeline, Card, EmptyState, ErrorState, LoadingState, Pill, ProfileAvatar } from '../components';
import { useRealtime } from '../hooks/useRealtime';
import { displayName, formatDateLong, formatMonth, greeting } from '../lib/format';

export function DashboardPage() {
  const user = useCurrentUser();
  const members = useMembers();
  const activity = useAudit({ scope: 'shared', limit: 8, page: 1 });
  const { online } = useRealtime();

  const sharedCount = PROFILE_SECTIONS.filter((s) => user.sharing[s].visibility !== 'private').length;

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
        <div className="nd-members" aria-label="Členové domácnosti">
          {members.data?.map((m) => (
            <Link key={m.id} to={`/clenove/${m.id}`} className="nd-member">
              <ProfileAvatar firstName={m.firstName} lastName={m.lastName} accent={m.accent} size={52} showStatus online={online.has(m.id)} />
              <span className="nd-member__name">{displayName(m)}</span>
              <span>{online.has(m.id) ? 'Online' : 'Offline'}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="nd-dashboard">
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

        <Card title="Moje soukromí" icon={<ShieldCheck size={18} />} detailTo="/nastaveni?tab=sdileni" detailLabel="Upravit">
          <p className="nd-muted" style={{ fontSize: 'var(--nd-fs-sm)' }}>
            Sdílíš {sharedCount} z {PROFILE_SECTIONS.length} částí profilu. Ostatní nic dalšího nevidí – ani přímým dotazem na server.
          </p>
          <div className="nd-section-list">
            {PROFILE_SECTIONS.map((s) => {
              const v = user.sharing[s].visibility;
              return (
                <Pill key={s} tone={v === 'shared' ? 'success' : v === 'selected' ? 'violet' : undefined}>
                  {SECTION_LABELS[s]}: {VISIBILITY_LABELS[v]}
                </Pill>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
