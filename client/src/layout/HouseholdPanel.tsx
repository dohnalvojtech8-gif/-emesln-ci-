import { Link, useLocation } from 'react-router-dom';
import { useConversations } from '../api/chat';
import { useMembers } from '../api/hooks';
import { ConversationRow } from '../chat/ConversationRow';
import { ErrorState, LoadingState, ProfileAvatar } from '../components';
import { useRealtime } from '../hooks/useRealtime';
import { displayName, fullName } from '../lib/format';

/** Pravý panel: kdo je právě online a poslední konverzace. */
export function HouseholdPanel({ onNavigate }: { onNavigate?: () => void }) {
  const members = useMembers();
  const conversations = useConversations().data ?? [];
  // Na stránce chatu jsou konverzace hned vedle, dvakrát být nemusí.
  const inChat = useLocation().pathname.startsWith('/chat');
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
            <ProfileAvatar person={m} size={38} showStatus online={isOnline} />
            <span>
              <div className="nd-side__member-name">{displayName(m)}</div>
              <div className={`nd-side__member-status${isOnline ? ' nd-side__member-status--online' : ''}`}>
                {isOnline ? 'Online' : fullName(m)}
              </div>
            </span>
          </Link>
        );
      })}
      {!inChat && conversations.length > 0 && (
        <>
          <h2 className="nd-side__title">Zprávy</h2>
          {conversations.slice(0, 6).map((c) => (
            <ConversationRow key={c.id} conversation={c} onOpen={onNavigate} />
          ))}
        </>
      )}
    </div>
  );
}
