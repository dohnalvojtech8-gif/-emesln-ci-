import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button, Card, FormField } from '../components';
import { BrandMark } from '../layout/Brand';

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Přihlášení se nezdařilo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="nd-auth">
      <Card className="nd-auth__card">
        <div className="nd-auth__brand">
          <BrandMark />
          <span className="nd-brand__name">Můj domov</span>
          <p className="nd-muted" style={{ fontSize: 'var(--nd-fs-sm)' }}>
            Soukromý systém naší domácnosti
          </p>
        </div>
        <form className="nd-form" onSubmit={submit} noValidate>
          {error && (
            <div className="nd-alert" role="alert">
              {error}
            </div>
          )}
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
        </form>
      </Card>
    </div>
  );
}
