import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, toApiError } from '../api/client';
import { disconnectDevice } from '../api/push';
import { qk } from '../api/hooks';
import { pendingInvite } from '../api/household';
import { loadOwnProfile } from '../api/profile';
import { forgetSignedUrls } from '../api/storage';
import { openedFromRecovery, supabase } from '../api/supabase';
import type { OwnProfile } from '../api/types';
import { applyTheme, isTheme } from '../lib/theme';

interface AuthValue {
  user: OwnProfile | null;
  loading: boolean;
  error: Error | null;
  /** Uživatel přišel z odkazu pro obnovu hesla a musí si nastavit nové. */
  recovering: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Vrátí true, když je potřeba nejdřív ověřit e-mail. */
  register: (input: { email: string; password: string; firstName: string; lastName: string }) => Promise<boolean>;
  requestReset: (email: string) => Promise<void>;
  setNewPassword: (password: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Znovu načte vlastní profil, nastavení a domácnost. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Kam se má uživatel vrátit z e-mailu; pozvánka tak přežije i otevření v jiném prohlížeči. */
const returnUrl = () => {
  const token = pendingInvite.get();
  return `${window.location.origin}${token ? `/pozvanka/${token}` : '/'}`;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  // undefined = ještě nevíme, null = nepřihlášený
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(openedFromRecovery);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') setRecovering(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const email = session?.user.email ?? '';

  // Po odhlášení nebo přepnutí účtu nesmí v paměti zůstat data předchozího uživatele.
  useEffect(() => {
    return () => {
      forgetSignedUrls();
      qc.removeQueries({ predicate: (q) => !(q.queryKey[0] === 'me' && q.queryKey[1] !== userId) });
    };
  }, [qc, userId]);

  const me = useQuery({
    queryKey: [...qk.me, userId],
    enabled: !!userId,
    queryFn: () => loadOwnProfile(userId!, email),
    staleTime: 5 * 60_000,
  });

  // Každý uživatel má vlastní vzhled; po přihlášení se použije jeho motiv.
  const theme = me.data?.settings.theme;
  useEffect(() => {
    if (isTheme(theme)) applyTheme(theme);
  }, [theme]);

  const login = useCallback(async (mail: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: mail.trim(), password });
    if (error) throw toApiError(error);
  }, []);

  const register = useCallback<AuthValue['register']>(async (input) => {
    const { data, error } = await supabase.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: { data: { first_name: input.firstName.trim(), last_name: input.lastName.trim() }, emailRedirectTo: returnUrl() },
    });
    if (error) throw toApiError(error);
    // U už ověřeného účtu server žádný e-mail nepošle a pozná se to jen podle prázdného seznamu identit.
    if (data.user?.identities?.length === 0) throw toApiError({ message: '', code: 'user_already_exists', status: 400 });
    return !data.session;
  }, []);

  const requestReset = useCallback(async (mail: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(mail.trim(), { redirectTo: `${window.location.origin}/` });
    if (error) throw toApiError(error);
  }, []);

  const setNewPassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw toApiError(error);
    await supabase.auth.signOut({ scope: 'others' });
    setRecovering(false);
  }, []);

  const changePassword = useCallback(
    async (current: string, next: string) => {
      const check = await supabase.auth.signInWithPassword({ email, password: current });
      if (check.error) {
        const err = toApiError(check.error);
        throw err.code === 'invalid_credentials' ? new ApiError(400, 'current_password_invalid', 'Současné heslo není správně.') : err;
      }
      await setNewPassword(next);
    },
    [email, setNewPassword],
  );

  const logout = useCallback(async () => {
    // Bez spojení se zařízení odhlásit nepodaří, odhlášení účtu to ale nesmí zastavit.
    await disconnectDevice().catch(() => {});
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw toApiError(error);
  }, []);

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: qk.me });
  }, [qc]);

  const value = useMemo<AuthValue>(
    () => ({
      user: (userId && me.data) || null,
      loading: session === undefined || (!!userId && me.isPending),
      error: userId ? me.error : null,
      recovering: recovering && !!userId,
      login,
      register,
      requestReset,
      setNewPassword,
      changePassword,
      logout,
      refresh,
    }),
    [userId, session, me.data, me.isPending, me.error, recovering, login, register, requestReset, setNewPassword, changePassword, logout, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth musí být uvnitř AuthProvider');
  return ctx;
}

/** Pro stránky za přihlášením – uživatel je vždy k dispozici. */
export function useCurrentUser(): OwnProfile {
  const { user } = useAuth();
  if (!user) throw new Error('Uživatel není přihlášen');
  return user;
}

/** Pro stránky domácnosti – uživatel do nějaké vždy patří. */
export function useHousehold(): NonNullable<OwnProfile['household']> {
  const { household } = useCurrentUser();
  if (!household) throw new Error('Uživatel nemá domácnost');
  return household;
}
