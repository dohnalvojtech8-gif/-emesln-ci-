import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../api/client';
import { saveProfile } from '../../api/profile';
import type { Accent } from '../../api/types';
import { useAuth, useCurrentUser } from '../../auth/AuthContext';
import { Button, FormField } from '../../components';
import { useToast } from '../../hooks/useToast';
import { AvatarPicker } from './AvatarPicker';

const ACCENTS: { value: Accent; label: string }[] = [
  { value: 'gold', label: 'Zlatá' },
  { value: 'blue', label: 'Modrá' },
  { value: 'violet', label: 'Fialová' },
  { value: 'green', label: 'Zelená' },
];

const TIMEZONES = ['Europe/Prague', 'Europe/Bratislava', 'Europe/Vienna', 'Europe/Berlin', 'Europe/London', 'UTC'];

export function ProfileForm() {
  const user = useCurrentUser();
  const { refresh } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    nickname: user.nickname,
    bio: user.bio,
    accent: user.accent,
    language: user.settings.language,
    timezone: user.settings.timezone,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveProfile(user.id, form);
      await refresh();
      toast('Profil byl uložen.', 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="nd-form" onSubmit={submit}>
      <AvatarPicker />
      <div className="nd-form__row">
        <FormField label="Jméno" required value={form.firstName} onChange={set('firstName')} maxLength={60} />
        <FormField label="Příjmení" value={form.lastName} onChange={set('lastName')} maxLength={60} />
        <FormField label="Přezdívka" value={form.nickname} onChange={set('nickname')} maxLength={40} />
      </div>
      <FormField as="textarea" label="O mně" value={form.bio} onChange={set('bio')} maxLength={500} hint="Viditelné podle nastavení sdílení „Osobní přehled“." />
      <div className="nd-form__row">
        <FormField as="select" label="Barva profilu" value={form.accent} onChange={set('accent')}>
          {ACCENTS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </FormField>
        <FormField as="select" label="Jazyk" value={form.language} onChange={set('language')} hint="Aplikace je zatím v češtině.">
          <option value="cs">Čeština</option>
          <option value="en">English</option>
        </FormField>
        <FormField as="select" label="Časové pásmo" value={form.timezone} onChange={set('timezone')}>
          {[...new Set([form.timezone, ...TIMEZONES])].map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </FormField>
      </div>
      <FormField label="E-mail pro přihlášení" value={user.email} disabled readOnly />
      <div className="nd-form__actions">
        <Button type="submit" variant="primary" loading={busy} disabled={!form.firstName.trim()}>
          Uložit profil
        </Button>
      </div>
    </form>
  );
}
