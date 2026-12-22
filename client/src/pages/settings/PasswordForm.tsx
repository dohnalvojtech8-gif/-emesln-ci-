import { useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Button, FormField } from '../../components';
import { useToast } from '../../hooks/useToast';
import { MIN_PASSWORD } from '../../lib/password';

export function PasswordForm() {
  const { changePassword } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) {
      setErrors({ confirm: 'Hesla se neshodují.' });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await changePassword(form.currentPassword, form.newPassword);
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      toast('Heslo bylo změněno. Ostatní zařízení byla odhlášena.', 'success');
    } catch (err) {
      const message = errorMessage(err, 'Změna se nezdařila.');
      const wrong = err instanceof ApiError && err.code === 'current_password_invalid';
      setErrors(wrong ? { currentPassword: message } : { newPassword: message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="nd-form" onSubmit={submit}>
      <FormField
        label="Současné heslo"
        type="password"
        autoComplete="current-password"
        required
        value={form.currentPassword}
        onChange={(e) => setForm((f) => ({ ...f, currentPassword: e.target.value }))}
        error={errors.currentPassword}
      />
      <div className="nd-form__row">
        <FormField
          label="Nové heslo"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          value={form.newPassword}
          onChange={(e) => setForm((f) => ({ ...f, newPassword: e.target.value }))}
          error={errors.newPassword}
          hint={`Alespoň ${MIN_PASSWORD} znaků.`}
        />
        <FormField
          label="Nové heslo znovu"
          type="password"
          autoComplete="new-password"
          required
          value={form.confirm}
          onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
          error={errors.confirm}
        />
      </div>
      <div className="nd-form__actions">
        <Button type="submit" variant="primary" loading={busy} disabled={!form.currentPassword || form.newPassword.length < MIN_PASSWORD}>
          Změnit heslo
        </Button>
      </div>
    </form>
  );
}
