import { Send } from 'lucide-react';
import { useState } from 'react';
import { sendMessage, useConversations, type RecordLink } from '../api/chat';
import { useMembers } from '../api/hooks';
import { useCurrentUser } from '../auth/AuthContext';
import { ErrorState, LoadingState, Modal } from '../components';
import { useAction } from '../hooks/useAction';
import { ConversationAvatar } from './ConversationAvatar';
import { conversationName } from './messages';

function Targets({ record, body = '', onClose }: { record?: RecordLink; body?: string; onClose: () => void }) {
  const me = useCurrentUser().id;
  const members = useMembers().data ?? [];
  const list = useConversations();
  const { busy, run } = useAction();
  return (
    <Modal open title="Poslat do chatu" onClose={onClose}>
      {list.isPending && <LoadingState rows={4} />}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      <div className="nd-menu-list">
        {list.data
          ?.filter((c) => c.members.length > 1)
          .map((c) => (
            <button key={c.id} type="button" disabled={busy} onClick={() => void run(() => sendMessage(me, c.id, { body, record }), `Posláno: ${conversationName(c, members, me)}`).then((ok) => ok && onClose())}>
              <ConversationAvatar conversation={c} members={members} me={me} size={34} />
              {conversationName(c, members, me)}
            </button>
          ))}
      </div>
      {!body && <p className="nd-muted nd-small">Pošle se název a odkaz. Podrobnosti uvidí jen ten, kdo má k záznamu přístup.</p>}
    </Modal>
  );
}

/** Pošle odkaz na záznam nebo text do vybrané konverzace. */
export function ShareToChat({ record, body }: { record?: RecordLink; body?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="nd-link" onClick={() => setOpen(true)}>
        <Send size={15} aria-hidden /> Poslat do chatu
      </button>
      {open && <Targets record={record} body={body} onClose={() => setOpen(false)} />}
    </>
  );
}
