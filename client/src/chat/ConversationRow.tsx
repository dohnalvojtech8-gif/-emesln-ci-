import { BellOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import type { Conversation } from '../api/chat';
import { useMemberName, useMembers } from '../api/hooks';
import { useCurrentUser } from '../auth/AuthContext';
import { NotificationBadge } from '../components';
import { useRealtime } from '../hooks/useRealtime';
import { ConversationAvatar } from './ConversationAvatar';
import { conversationName, lastTime } from './messages';

/** Konverzace v seznamu: kdo, co naposledy, kdy a kolik zpráv čeká. */
export function ConversationRow({ conversation: c, onOpen }: { conversation: Conversation; onOpen?: () => void }) {
  const me = useCurrentUser().id;
  const members = useMembers().data ?? [];
  const nameOf = useMemberName();
  const { online } = useRealtime();
  let last: ReactNode = 'Zatím žádná zpráva';
  if (c.last_at) {
    const who = c.last_author === me ? 'Ty: ' : c.kind === 'direct' ? '' : `${nameOf(c.last_author)}: `;
    last = who + (c.last_deleted ? 'Smazaná zpráva' : c.last_text);
  }
  return (
    <NavLink to={`/chat/${c.id}`} className={`nd-conv${c.unread ? ' nd-conv--new' : ''}`} onClick={onOpen}>
      <ConversationAvatar conversation={c} members={members} me={me} online={c.kind === 'direct' ? online : undefined} />
      <span className="nd-conv__text">
        <strong>{conversationName(c, members, me)}</strong>
        <span>{last}</span>
      </span>
      <span className="nd-conv__side">
        {c.last_at && <time dateTime={c.last_at}>{lastTime(c.last_at)}</time>}
        {c.muted ? <BellOff size={14} aria-label="Ztlumeno" /> : <NotificationBadge count={c.unread} />}
      </span>
    </NavLink>
  );
}
