import { Copy, Pencil, Pin, PinOff, Reply, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { deleteMessage, EMOJI, pinMessage, type Conversation, type Emoji, type Message } from '../api/chat';
import { Button, Modal } from '../components';
import { useAction } from '../hooks/useAction';
import { useToast } from '../hooks/useToast';
import { messageText, seenBy } from './messages';

/** Co jde se zprávou udělat. Upravit a smazat jen vlastní. */
export function MessageSheet({ message: m, conversation, me, nameOf, onReact, onReply, onEdit, onClose }: {
  message: Message;
  conversation: Conversation;
  me: string;
  nameOf: (id: string | null) => string;
  onReact: (message: Message, emoji: Emoji | null) => void;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onClose: () => void;
}) {
  const { busy, run } = useAction();
  const toast = useToast();
  const [removing, setRemoving] = useState(false);
  const mine = m.author_id === me;
  const own = m.reactions.find((r) => r.user_id === me)?.emoji;
  const seen = seenBy(conversation, m).filter((id) => id !== me);
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  if (removing)
    return (
      <Modal
        open
        title="Smazat zprávu?"
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Nechat</Button>
            <Button variant="danger" loading={busy} onClick={() => void run(() => deleteMessage(m), 'Zpráva je smazaná.').then((ok) => ok && onClose())}>
              Smazat
            </Button>
          </>
        }
      >
        <p>Zpráva i její přílohy zmizí všem účastníkům. Vrátit to nejde.</p>
      </Modal>
    );
  return (
    <Modal open title="Zpráva" onClose={onClose}>
      <div className="nd-reacts" role="group" aria-label="Reakce">
        {EMOJI.map((emoji) => (
          <button key={emoji} type="button" aria-pressed={own === emoji} onClick={then(() => onReact(m, own === emoji ? null : emoji))}>
            {emoji}
          </button>
        ))}
      </div>
      <p className="nd-msg-preview">{messageText(m)}</p>
      <div className="nd-menu-list">
        <button type="button" onClick={then(() => onReply(m))}>
          <Reply size={18} aria-hidden /> Odpovědět
        </button>
        {m.body && (
          <button type="button" onClick={then(() => void navigator.clipboard.writeText(m.body).then(() => toast('Text je zkopírovaný.', 'success'), () => toast('Text se nepodařilo zkopírovat.', 'error')))}>
            <Copy size={18} aria-hidden /> Kopírovat text
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => void run(() => pinMessage(m.id, !m.pinned_at), m.pinned_at ? 'Zpráva už není připnutá.' : 'Zpráva je připnutá.').then((ok) => ok && onClose())}>
          {m.pinned_at ? <PinOff size={18} aria-hidden /> : <Pin size={18} aria-hidden />} {m.pinned_at ? 'Odepnout' : 'Připnout'}
        </button>
        {mine && m.body && (
          <button type="button" onClick={then(() => onEdit(m))}>
            <Pencil size={18} aria-hidden /> Upravit
          </button>
        )}
        {mine && (
          <button type="button" className="nd-danger" onClick={() => setRemoving(true)}>
            <Trash2 size={18} aria-hidden /> Smazat
          </button>
        )}
      </div>
      {mine && <p className="nd-muted nd-small">{seen.length ? `Přečteno: ${seen.map(nameOf).join(', ')}` : 'Zatím nepřečteno'}</p>}
    </Modal>
  );
}
