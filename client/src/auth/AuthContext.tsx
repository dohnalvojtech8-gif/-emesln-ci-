import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { api, ApiError } from '../api/client';
import { qk } from '../api/hooks';
import type { OwnProfile } from '../api/types';
import { applyTheme, isTheme } from '../lib/theme';

interface AuthValue {
  user: OwnProfile | null;
  loading: boolean;
  error: Error | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: OwnProfile) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: qk.me,
    queryFn: async () => {
      try {
        return (await api.get<{ user: OwnProfile }>('/auth/me')).user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 5 * 60_000,
    retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
  });

  // Každý uživatel má vlastní vzhled; po přihlášení se použije jeho motiv.
  const theme = me.data?.settings.theme;
  useEffect(() => {
    if (isTheme(theme)) applyTheme(theme);
  }, [theme]);

  const login = useCallback(
    async (email: string, password: string) => {
      const { user } = await api.post<{ user: OwnProfile }>('/auth/login', { email, password });
      // Data předchozího uživatele zahodíme; dotaz „me“ ponecháme, aby se UI hned přepnulo.
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      qc.setQueryData(qk.me, user);
    },
    [qc],
  );

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    qc.setQueryData(qk.me, null);
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  }, [qc]);

  const setUser = useCallback((user: OwnProfile) => qc.setQueryData(qk.me, user), [qc]);

  const value = useMemo<AuthValue>(
    () => ({ user: me.data ?? null, loading: me.isPending, error: me.error, login, logout, setUser }),
    [me.data, me.isPending, me.error, login, logout, setUser],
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
