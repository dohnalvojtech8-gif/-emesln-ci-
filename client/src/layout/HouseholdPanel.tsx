import { Link } from 'react-router-dom';
import { useMembers } from '../api/hooks';
import { ErrorState, LoadingState, ProfileAvatar } from '../components';
import { useRealtime } from '../hooks/useRealtime';
import { displayName, fullName } from '../lib/format';

/**
 * Pravý panel (místo budoucího panelu chatů, DESIGN_SPEC ~300 px).
 * Zatím ukazuje živou přítomnost členů; chaty přibudou v etapě 4.
 */
export function HouseholdPanel({ onNavigate }: { onNavigate?: () => void }) {
  const members = useMembers();
  const { online } = useRealtime();
  return (
    <div className="nd-side">
      <h2 className="nd-side__title">Domácnost</h2>
      {members.isPending && <LoadingState rows={3} />}
      {members.isError && <ErrorState error={members.error} onRetry={() => void members.refetch()} />}
      {members.data?.map((m) => {
        const isOnline = online.has(m.id);
        return (
          <Link key={m.id} to={`/clenove/${m.id}`} className="nd-side__member" onClick={onNavigate}>
            <ProfileAvatar firstName={m.firstName} lastName={m.lastName} accent={m.accent} size={38} showStatus online={isOnline} />
            <span>
              <div className="nd-side__member-name">{displayName(m)}</div>
              <div className={`nd-side__member-status${isOnline ? ' nd-side__member-status--online' : ''}`}>
                {isOnline ? 'Online' : fullName(m)}
              </div>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
