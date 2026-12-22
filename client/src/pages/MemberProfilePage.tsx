import { CalendarDays, History, Lock, MessageCircle, Target } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useConversations } from '../api/chat';
import { useCalendar } from '../api/calendar';
import { useGoals } from '../api/goals';
import { useMemberProfile } from '../api/hooks';
import { PROFILE_SECTIONS, ROLE_LABELS, SECTION_LABELS, type MemberProfile } from '../api/types';
import { useCurrentUser } from '../auth/AuthContext';
import { ItemRow } from '../calendar/ItemRow';
import { Card, ErrorState, LinkButton, LoadingState, Pill, ProfileAvatar } from '../components';
import { GoalCard } from '../goals/GoalCard';
import { useRealtime } from '../hooks/useRealtime';
import { addDays, formatDate, todayISO } from '../lib/dates';
import { fullName } from '../lib/format';
import { MemberStats } from './reports/MemberStats';

export function MyProfilePage() {
  return <ProfileView id={useCurrentUser().id} />;
}

export function MemberProfilePage() {
  const { id = '' } = useParams();
  return <ProfileView id={id} />;
}

function ProfileView({ id }: { id: string }) {
  const profile = useMemberProfile(id, useCurrentUser().id);
  const { online } = useRealtime();
  const chat = useConversations().data?.find((c) => c.kind === 'direct' && c.members.some((m) => m.user_id === id));

  if (profile.isPending) return <LoadingState />;
  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} title="Profil se nepodařilo načíst" />;
  const p = profile.data;

  return (
    <div className="nd-page">
      <Card>
        <div className="nd-profile-head">
          <ProfileAvatar person={p} size={72} showStatus online={online.has(p.id)} />
          <div className="nd-profile-head__text">
            <div className="nd-profile-head__name">
              {fullName(p)}
              {p.nickname && <span className="nd-muted"> „{p.nickname}“</span>}
            </div>
            <div className="nd-muted">
              {ROLE_LABELS[p.role]} · v domácnosti od {formatDate(p.joinedAt.slice(0, 10))}
            </div>
            {p.overview?.bio && <p>{p.overview.bio}</p>}
          </div>
          {p.isSelf && (
            <LinkButton to="/nastaveni">Upravit profil</LinkButton>
          )}
          {!p.isSelf && chat && (
            <LinkButton to={`/chat/${chat.id}`} variant="primary">
              <MessageCircle size={16} aria-hidden /> Napsat zprávu
            </LinkButton>
          )}
        </div>
      </Card>

      <MemberStats member={p} />
      <div className="nd-dashboard">
        <MemberGoals member={p} />
        <MemberPlans member={p} />
        <Card title={p.isSelf ? 'Co sdílím' : 'Co s tebou sdílí'} icon={<Lock size={18} />} detailTo={p.isSelf ? '/nastaveni?tab=sdileni' : undefined} detailLabel="Změnit">
          <div className="nd-section-list">
            {PROFILE_SECTIONS.map((s) => {
              const visible = p.visibleSections.includes(s);
              return (
                <Pill key={s} tone={visible ? 'success' : undefined}>
                  {SECTION_LABELS[s]}: {visible ? 'viditelné' : 'skryté'}
                </Pill>
              );
            })}
          </div>
        </Card>
        {p.isSelf && (
          <Card title="Historie" icon={<History size={18} />} detailTo="/historie" detailLabel="Otevřít">
            <p className="nd-muted nd-small">Tvoje soukromé změny a společné události domácnosti. Záznamy nelze upravit ani smazat.</p>
          </Card>
        )}
      </div>
    </div>
  );
}

function MemberGoals({ member }: { member: MemberProfile }) {
  const goals = useGoals();
  const own = (goals.data ?? []).filter((g) => g.status === 'active' && g.owner_id === member.id && g.household_id === null);
  return (
    <Card title="Osobní cíle" icon={<Target size={18} />} detailTo={member.isSelf ? '/cile' : undefined} detailLabel="Všechny cíle">
      {goals.isPending && <LoadingState rows={2} />}
      {goals.isError && <ErrorState error={goals.error} onRetry={() => void goals.refetch()} />}
      {goals.data && !own.length && <p className="nd-muted nd-small">{member.isSelf ? 'Zatím žádný osobní cíl.' : 'Žádný cíl s tebou nesdílí.'}</p>}
      <div className="nd-goals">
        {own.map((g) => (
          <GoalCard key={g.id} goal={g} />
        ))}
      </div>
    </Card>
  );
}

const AHEAD = 30;
/** Osobní události a plánované platby na příštích třicet dní. Cizí jen ty, které mi člen zpřístupnil. */
function MemberPlans({ member }: { member: MemberProfile }) {
  const today = todayISO();
  const calendar = useCalendar(today, addDays(today, AHEAD));
  const own = (calendar.data ?? []).filter((i) => i.owner_id === member.id && i.visibility !== 'shared' && !i.done).sort((a, b) => a.day.localeCompare(b.day));
  return (
    <Card title="Osobní plány a události" icon={<CalendarDays size={18} />} detailTo={member.isSelf ? '/kalendar' : undefined} detailLabel="Kalendář">
      {calendar.isPending && <LoadingState rows={2} />}
      {calendar.isError && <ErrorState error={calendar.error} onRetry={() => void calendar.refetch()} />}
      {calendar.data && !own.length && <p className="nd-muted nd-small">{member.isSelf ? `Na příštích ${AHEAD} dní nemáš nic osobního.` : 'Nic s tebou nesdílí.'}</p>}
      <ul className="nd-rows">
        {own.slice(0, 6).map((i) => (
          <li key={`${i.source}${i.id}${i.day}`}>
            <ItemRow item={i} showDay />
          </li>
        ))}
      </ul>
    </Card>
  );
}
