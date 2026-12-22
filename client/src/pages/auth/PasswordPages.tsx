import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Button, FormField } from '../../components';
import { useSubmit } from '../../hooks/useSubmit';
import { useToast } from '../../hooks/useToast';
import { MIN_PASSWORD } from '../../lib/password';
import { AuthForm, AuthLayout } from './AuthLayout';

export function ForgotPasswordPage() {
  const { requestReset } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, submit } = useSubmit(async () => {
    await requestReset(email);
    setSent(true);
  }, 'Odeslání se nezdařilo.');
  const footer = <Link to="/">Zpět na přihlášení</Link>;
  if (sent) {
    return (
      <AuthLayout
        title="Zkontroluj e-mail"
        text={`Pokud u nás ${email} má účet, přijde na něj odkaz pro nastavení nového hesla.`}
        footer={footer}
      />
    );
  }
  return (
    <AuthLayout title="Zapomenuté heslo" text="Pošleme ti odkaz, přes který si nastavíš nové." footer={footer}>
      <AuthForm error={error} onSubmit={() => void submit()}>
        <FormField label="E-mail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit" variant="primary" block loading={busy} disabled={!email}>
          Poslat odkaz
        </Button>
      </AuthForm>
    </AuthLayout>
  );
}

export function NewPasswordPage() {
  const { setNewPassword } = useAuth();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useSubmit(async () => {
    await setNewPassword(password);
    toast('Nové heslo je nastavené.', 'success');
  }, 'Změna hesla se nezdařila.');
  return (
    <AuthLayout title="Nastav si nové heslo" text="Ostatní zařízení se po změně odhlásí.">
      <AuthForm error={error} onSubmit={() => void submit()}>
        <FormField
          label="Nové heslo"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={`Alespoň ${MIN_PASSWORD} znaků.`}
        />
        <Button type="submit" variant="primary" block loading={busy} disabled={password.length < MIN_PASSWORD}>
          Uložit heslo
        </Button>
      </AuthForm>
    </AuthLayout>
  );
}
