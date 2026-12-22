import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { errorMessage } from '../../api/client';
import { removeAvatar, uploadAvatar } from '../../api/profile';
import { useAuth, useCurrentUser } from '../../auth/AuthContext';
import { Button, ProfileAvatar } from '../../components';
import { useToast } from '../../hooks/useToast';

export function AvatarPicker() {
  const user = useCurrentUser();
  const { refresh } = useAuth();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      await refresh();
      toast(done, 'success');
    } catch (err) {
      toast(errorMessage(err, 'Fotku se nepodařilo uložit.'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void run(() => uploadAvatar(user.id, file, user.avatarPath), 'Fotka je uložená.');
  };

  return (
    <div className="nd-avatar-picker">
      <ProfileAvatar person={user} size={72} />
      <div className="nd-avatar-picker__actions">
        <input ref={input} type="file" accept="image/*" hidden onChange={pick} aria-label="Profilová fotka" />
        <Button icon={<Camera size={16} />} loading={busy} onClick={() => input.current?.click()}>
          {user.avatarPath ? 'Změnit fotku' : 'Přidat fotku'}
        </Button>
        {user.avatarPath && (
          <Button
            variant="ghost"
            icon={<Trash2 size={16} />}
            disabled={busy}
            onClick={() => void run(() => removeAvatar(user.id, user.avatarPath!), 'Fotka je odstraněná.')}
          >
            Odebrat
          </Button>
        )}
      </div>
    </div>
  );
}
