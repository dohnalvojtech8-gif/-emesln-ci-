import { MessageCircle, Search, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useConversations, useMessageSearch } from '../../api/chat';
import { useMemberName, useMembers } from '../../api/hooks';
import { useCurrentUser } from '../../auth/AuthContext';
import { ConversationRow } from '../../chat/ConversationRow';
import { GroupForm } from '../../chat/GroupForm';
import { conversationName, lastTime } from '../../chat/messages';
import { Room } from '../../chat/Room';
import { Button, EmptyState, ErrorState, LoadingState } from '../../components';

/** Výsledky hledání napříč konverzacemi, ve kterých uživatel je. */
function SearchResults({ query }: { query: string }) {
  const me = useCurrentUser().id;
  const members = useMembers().data ?? [];
  const nameOf = useMemberName();
  const conversations = useConversations().data ?? [];
  const found = useMessageSearch(query);
  if (found.isError) return <ErrorState error={found.error} onRetry={() => void found.refetch()} />;
  if (!found.data) return <LoadingState rows={4} />;
  if (!found.data.length) return <p className="nd-muted nd-small nd-chat__none">Žádná zpráva s tímhle textem.</p>;
  return (
    <ul>
      {found.data.map((m) => {
        const c = conversations.find((x) => x.id === m.conversation_id);
        return (
          <li key={m.id}>
            <Link to={`/chat/${m.conversation_id}?zprava=${m.id}`} className="nd-conv">
              <span className="nd-conv__text">
                <strong>{[m.author_id === me ? 'Ty' : nameOf(m.author_id), c && conversationName(c, members, me)].filter(Boolean).join(' · ')}</strong>
                <span>{m.body}</span>
              </span>
              <span className="nd-conv__side">
                <time dateTime={m.created_at}>{lastTime(m.created_at)}</time>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function ChatPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const list = useConversations();
  const [query, setQuery] = useState('');
  const [grouping, setGrouping] = useState(false);
  const current = list.data?.find((c) => c.id === id);
  return (
    <div className={`nd-chat${id ? ' nd-chat--open' : ''}`}>
      <section className="nd-chat__list" aria-label="Konverzace">
        <div className="nd-chat__tools">
          <label className="nd-search">
            <Search size={16} aria-hidden />
            <input type="search" aria-label="Hledat ve zprávách" placeholder="Hledat ve zprávách" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <Button icon={<UsersRound size={16} />} onClick={() => setGrouping(true)}>
            Nová skupina
          </Button>
        </div>
        {query.trim().length >= 2 ? (
          <SearchResults query={query} />
        ) : (
          <>
            {list.isPending && <LoadingState rows={4} />}
            {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
            <ul>
              {list.data?.map((c) => (
                <li key={c.id}>
                  <ConversationRow conversation={c} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <div className="nd-chat__room">
        {current && <Room key={current.id} conversation={current} />}
        {!current && id && list.data && <EmptyState icon={<MessageCircle size={20} />} title="Konverzace tu není" text="Možná už v ní nejsi." action={<Link to="/chat" className="nd-btn">Všechny konverzace</Link>} />}
        {!id && <EmptyState icon={<MessageCircle size={20} />} title="Vyber konverzaci" text="Společný chat vidí všichni, soukromé zprávy jen vy dva." />}
      </div>
      {grouping && <GroupForm onClose={() => setGrouping(false)} onDone={(created) => navigate(`/chat/${created}`)} />}
    </div>
  );
}
