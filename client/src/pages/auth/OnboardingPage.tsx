import { useState } from 'react';
import { ApiError } from '../../api/client';
import { acceptInvitation, createHousehold, parseInvite, pendingInvite } from '../../api/household';
import { useAuth, useCurrentUser } from '../../auth/AuthContext';
import { Button, FormField, Segmented } from '../../components';
import { useSubmit } from '../../hooks/useSubmit';
import { displayName } from '../../lib/format';
import { AuthForm, AuthLayout } from './AuthLayout';

type Mode = 'join' | 'create';

/** Přihlášený uživatel bez domácnosti: založí si ji, nebo přijme pozvánku. */
export function OnboardingPage() {
  const user = useCurrentUser();
  const { refresh, logout } = useAuth();
  const [invite, setInvite] = useState(pendingInvite.get);
  const [mode, setMode] = useState<Mode>(invite ? 'join' : 'create');
  const [name, setName] = useState('');
  const [link, setLink] = useState('');

  const create = useSubmit(async () => {
    await createHousehold(name);
    pendingInvite.clear();
    await refresh();
  }, 'Domácnost se nepodařilo založit.');
  const join = useSubmit(async () => {
    const token = invite ?? parseInvite(link);
    if (!token) throw new ApiError(400, 'INVITE', 'Tohle nevypadá jako odkaz s pozvánkou.');
    try {
      await acceptInvitation(token);
    } catch (err) {
      // Neplatný kód si dál nepamatujeme, uživatel může vložit jiný.
      if (err instanceof ApiError && err.code === 'P0001') {
        pendingInvite.clear();
        setInvite(null);
      }
      throw err;
    }
    pendingInvite.clear();
    await refresh();
  }, 'Pozvánku se nepodařilo přijmout.');

  return (
    <AuthLayout
      title={`Vítej, ${displayName(user) || 'doma'}`}
      text="Ještě zbývá domácnost, do které patříš."
      footer={
        <button type="button" className="nd-link" onClick={() => void logout()}>
          Odhlásit se ({user.email})
        </button>
      }
    >
      <Segmented<Mode>
        label="Jak začít"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'create', label: 'Založit novou' },
          { value: 'join', label: 'Mám pozvánku' },
        ]}
      />
      {mode === 'create' ? (
        <AuthForm key="create" error={create.error} onSubmit={() => void create.submit()}>
          <FormField
            label="Název domácnosti"
            required
            maxLength={80}
            placeholder="Například Dům bratrů"
            value={name}
            onChange={(e) => setName(e.target.value)}
            hint="Budeš jejím správcem a pozveš ostatní. Do jejich soukromých financí neuvidíš."
          />
          <Button type="submit" variant="primary" block loading={create.busy} disabled={!name.trim()}>
            Založit domácnost
          </Button>
        </AuthForm>
      ) : (
        <AuthForm key="join" error={join.error} onSubmit={() => void join.submit()}>
          {invite ? (
            <p className="nd-muted">Pozvánku máš připravenou, stačí ji potvrdit.</p>
          ) : (
            <FormField
              label="Odkaz s pozvánkou"
              required
              value={link}
              onChange={(e) => setLink(e.target.value)}
              hint="Platí jen pro e-mail, na který byla pozvánka vystavená."
            />
          )}
          <Button type="submit" variant="primary" block loading={join.busy} disabled={!invite && !link.trim()}>
            Připojit se k domácnosti
          </Button>
        </AuthForm>
      )}
    </AuthLayout>
  );
}
