import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { createGroup, updateGroup, type Conversation } from '../api/chat';
import { useMembers } from '../api/hooks';
import { useCurrentUser } from '../auth/AuthContext';
import { FormField, ProfileAvatar } from '../components';
import { FormModal } from '../finance/FormModal';
import { useSubmit } from '../hooks/useSubmit';
import { fullName } from '../lib/format';

/** Nová skupina, nebo úprava názvu a účastníků. */
export function GroupForm({ edit, onDone, onClose }: { edit?: Conversation; onDone?: (id: string) => void; onClose: () => void }) {
  const me = useCurrentUser().id;
  const others = (useMembers().data ?? []).filter((m) => m.id !== me);
  const [title, setTitle] = useState(edit?.title ?? '');
  const [chosen, setChosen] = useState<string[]>(edit?.members.map((m) => m.user_id).filter((id) => id !== me) ?? []);
  const qc = useQueryClient();
  const { busy, error, submit } = useSubmit(async () => {
    if (edit) await updateGroup(edit.id, title, chosen);
    const id = edit ? edit.id : await createGroup(title, chosen);
    await qc.invalidateQueries({ queryKey: ['chat'] });
    onDone?.(id);
    onClose();
  });
  return (
    <FormModal title={edit ? 'Upravit skupinu' : 'Nová skupina'} submit={edit ? 'Uložit' : 'Založit skupinu'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <FormField label="Název skupiny" value={title} maxLength={60} placeholder="Třeba Rekonstrukce" onChange={(e) => setTitle(e.target.value)} />
      <fieldset className="nd-fieldset">
        <legend className="nd-field__label">Kdo ve skupině bude</legend>
        <ul className="nd-split">
          {others.map((m) => (
            <li key={m.id}>
              <label className="nd-split__who">
                <input type="checkbox" checked={chosen.includes(m.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, m.id] : chosen.filter((id) => id !== m.id))} />
                <ProfileAvatar person={m} size={32} />
                {fullName(m)}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <p className="nd-muted nd-small">Zprávy uvidí jen účastníci skupiny. Nově přidaný člen uvidí i starší zprávy.</p>
    </FormModal>
  );
}
