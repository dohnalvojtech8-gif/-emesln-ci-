import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Button, FormField } from '../../components';
import { useSubmit } from '../../hooks/useSubmit';
import { MIN_PASSWORD } from '../../lib/password';
import { AuthForm, AuthLayout } from './AuthLayout';

export function RegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const [verify, setVerify] = useState(false);
  const { busy, error, submit } = useSubmit(async () => setVerify(await register(form)), 'Registrace se nezdařila.');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const back = <Link to="/">Zpět na přihlášení</Link>;

  if (verify) {
    return (
      <AuthLayout
        title="Ověř svůj e-mail"
        text={
          <>
            Na adresu <strong>{form.email}</strong> přijde odkaz. Otevřením ho účet ověříš a rovnou se přihlásíš. Když nedorazí, podívej se i do spamu.
          </>
        }
        footer={back}
      />
    );
  }
  return (
    <AuthLayout title="Nový účet" text="Domácnost si založíš, nebo se připojíš přes pozvánku, hned v dalším kroku." footer={back}>
      <AuthForm error={error} onSubmit={() => void submit()}>
        <FormField label="Jméno" autoComplete="given-name" required maxLength={60} value={form.firstName} onChange={set('firstName')} />
        <FormField label="Příjmení" autoComplete="family-name" maxLength={60} value={form.lastName} onChange={set('lastName')} />
        <FormField label="E-mail" type="email" autoComplete="username" required value={form.email} onChange={set('email')} />
        <FormField
          label="Heslo"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={set('password')}
          hint={`Alespoň ${MIN_PASSWORD} znaků.`}
        />
        <Button
          type="submit"
          variant="primary"
          block
          loading={busy}
          disabled={!form.firstName.trim() || !form.email || form.password.length < MIN_PASSWORD}
        >
          Vytvořit účet
        </Button>
      </AuthForm>
    </AuthLayout>
  );
}
