import { Camera, LogOut, Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { leaveGroup, muteConversation, type Conversation } from '../api/chat';
import { uploadFile } from '../api/files';
import { useCurrentUser } from '../auth/AuthContext';
import type { Member } from '../api/types';
import { Button, Modal, ProfileAvatar, Switch } from '../components';
import { useAction } from '../hooks/useAction';
import { useRealtime } from '../hooks/useRealtime';
import { fullName } from '../lib/format';
import { ConversationAvatar } from './ConversationAvatar';
import { GroupForm } from './GroupForm';
import { conversationName } from './messages';

/** Účastníci, ztlumení a u skupiny i název, fotka a odchod. */
export function RoomSettings({ conversation: c, members, onClose }: { conversation: Conversation; members: Member[]; onClose: () => void }) {
  const me = useCurrentUser().id;
  const { online } = useRealtime();
  const { busy, run } = useAction();
  const navigate = useNavigate();
  const photo = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<'edit' | 'leave' | null>(null);
  const group = c.kind === 'group';
  const people = members.filter((m) => c.members.some((x) => x.user_id === m.id));

  if (step === 'edit') return <GroupForm edit={c} onClose={onClose} />;
  if (step === 'leave')
    return (
      <Modal
        open
        title="Odejít ze skupiny?"
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Zůstat</Button>
            <Button variant="danger" loading={busy} onClick={() => void run(() => leaveGroup(c.id), 'Ve skupině už nejsi.').then((ok) => ok && (onClose(), navigate('/chat', { replace: true })))}>
              Odejít
            </Button>
          </>
        }
      >
        <p>Zprávy téhle skupiny už neuvidíš. Vrátit tě může jen ten, kdo skupinu spravuje.</p>
      </Modal>
    );
  return (
    <Modal open title="O konverzaci" onClose={onClose}>
      <div className="nd-room-about">
        <ConversationAvatar conversation={c} members={members} me={me} size={72} />
        <strong>{conversationName(c, members, me)}</strong>
        <span className="nd-muted nd-small">
          {c.kind === 'shared' ? 'Píšou sem všichni členové domácnosti.' : group ? 'Vidí ji jen účastníci skupiny.' : 'Vidíte ji jen vy dva, správce domácnosti ne.'}
        </span>
      </div>
      <Switch label="Upozorňovat na zprávy" text="Vypnutím konverzaci ztlumíš jen pro sebe" checked={!c.muted} disabled={busy} onChange={(on) => void run(() => muteConversation(c.id, me, !on))} />
      <ul className="nd-people" aria-label="Účastníci">
        {people.map((m) => (
          <li key={m.id}>
            <Link to={`/clenove/${m.id}`}>
              <ProfileAvatar person={m} size={34} showStatus online={online.has(m.id)} />
              {fullName(m)}
              {m.id === me && <span className="nd-muted"> (ty)</span>}
            </Link>
          </li>
        ))}
      </ul>
      {group && (
        <div className="nd-actions">
          {c.manage && (
            <Button icon={<Pencil size={16} />} onClick={() => setStep('edit')}>
              Název a účastníci
            </Button>
          )}
          <Button icon={<Camera size={16} />} loading={busy} onClick={() => photo.current?.click()}>
            Fotka skupiny
          </Button>
          <Button variant="danger" icon={<LogOut size={16} />} onClick={() => setStep('leave')}>
            Odejít
          </Button>
          <input
            ref={photo}
            type="file"
            hidden
            accept="image/*"
            aria-label="Fotka skupiny"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void run(() => uploadFile(me, file, { entity: 'conversation', id: c.id, kind: 'photo' }), 'Fotka je změněná.');
            }}
          />
        </div>
      )}
    </Modal>
  );
}
