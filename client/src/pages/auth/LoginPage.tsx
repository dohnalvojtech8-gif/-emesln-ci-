import { useState } from 'react';
import { Link } from 'react-router-dom';
import { pendingInvite } from '../../api/household';
import { linkError } from '../../api/supabase';
import { useAuth } from '../../auth/AuthContext';
import { Button, FormField } from '../../components';
import { useSubmit } from '../../hooks/useSubmit';
import { AuthForm, AuthLayout } from './AuthLayout';

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useSubmit(() => login(email, password), 'Přihlášení se nezdařilo.');
  const expired = linkError ? 'Odkaz z e-mailu už neplatí. Pokud už jednou fungoval, účet je ověřený a stačí se přihlásit.' : null;

  return (
    <AuthLayout
      title="Přihlášení"
      text={pendingInvite.get() ? 'Máš pozvánku do domácnosti. Přihlas se, nebo si vytvoř účet.' : 'Soukromý prostor naší domácnosti'}
      footer={
        <>
          <Link to="/registrace">Vytvořit účet</Link>
          <Link to="/zapomenute-heslo">Zapomenuté heslo</Link>
        </>
      }
    >
      <AuthForm error={error ?? expired} onSubmit={() => void submit()}>
        <FormField label="E-mail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <FormField
          label="Heslo"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" variant="primary" block loading={busy} disabled={!email || !password}>
          Přihlásit se
        </Button>
      </AuthForm>
    </AuthLayout>
  );
}
