import { Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMembers } from '../api/hooks';
import { Card, ErrorState, LoadingState, ProfileAvatar } from '../components';
import { useRealtime } from '../hooks/useRealtime';
import { displayName, fullName } from '../lib/format';

export function MembersPage() {
  const members = useMembers();
  const { online } = useRealtime();
  return (
    <div className="nd-page">
      <Card title="Členové domácnosti" icon={<Users size={18} />}>
        {members.isPending && <LoadingState rows={3} />}
        {members.isError && <ErrorState error={members.error} onRetry={() => void members.refetch()} />}
        {members.data?.map((m) => (
          <Link key={m.id} to={`/clenove/${m.id}`} className="nd-side__member">
            <ProfileAvatar firstName={m.firstName} lastName={m.lastName} accent={m.accent} size={44} showStatus online={online.has(m.id)} />
            <span>
              <div className="nd-side__member-name">{displayName(m)}</div>
              <div className="nd-side__member-status">{fullName(m)}</div>
            </span>
          </Link>
        ))}
      </Card>
    </div>
  );
}
