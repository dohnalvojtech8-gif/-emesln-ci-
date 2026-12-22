import { House, Users } from 'lucide-react';
import type { Conversation } from '../api/chat';
import type { Member } from '../api/types';
import { ProfileAvatar } from '../components';
import { partner } from './messages';

export function ConversationAvatar({ conversation, members, me, size = 44, online }: { conversation: Conversation; members: Member[]; me: string; size?: number; online?: Set<string> }) {
  const other = members.find((m) => m.id === partner(conversation, me));
  if (other) return <ProfileAvatar person={other} size={size} showStatus={online !== undefined} online={online?.has(other.id)} />;
  const Icon = conversation.kind === 'shared' ? House : Users;
  return (
    <span className="nd-chat-icon" style={{ width: size, height: size }} aria-hidden>
      {conversation.photo ? <img src={conversation.photo} alt="" /> : <Icon size={size * 0.45} />}
    </span>
  );
}
