import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '../api/supabase';

/** Zprávy chodí často, proto obnoví jen chat a upozornění. Ostatní změny se promítají na víc místech, obnoví se vše. */
const ONLY: Record<string, string[]> = { chat: ['chat'], notifications: ['notifications'] };

interface RealtimeValue {
  connected: boolean;
  online: Set<string>;
}

const RealtimeContext = createContext<RealtimeValue>({ connected: false, online: new Set() });

/**
 * Živé spojení: kdo je online a okamžitá synchronizace.
 * Kanály jsou soukromé a posílají jen signál „něco se změnilo“; samotná data si klient
 * načte znovu, takže o tom, co uvidí, vždy rozhodnou pravidla v databázi.
 */
export function RealtimeProvider({ userId, householdId, children }: { userId: string; householdId: string; children: ReactNode }) {
  const qc = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState<Set<string>>(new Set());

  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Více změn najednou (například rozdělení výdaje) obnoví data jen jednou.
    let keys: Set<string> | null = new Set();
    const refresh = (message?: { payload?: { entity?: string } }) => {
      const only = ONLY[message?.payload?.entity ?? ''];
      keys = only && keys ? new Set([...keys, ...only]) : null;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (keys) for (const key of keys) void qc.invalidateQueries({ queryKey: [key] });
        else void qc.invalidateQueries();
        keys = new Set();
      }, 150);
    };
    const household = supabase.channel(`household:${householdId}`, { config: { private: true, presence: { key: userId } } });
    const own = supabase.channel(`user:${userId}`, { config: { private: true } });

    void supabase.realtime.setAuth().then(() => {
      if (closed) return;
      household
        .on('broadcast', { event: 'changed' }, refresh)
        .on('presence', { event: 'sync' }, () => setOnline(new Set(Object.keys(household.presenceState()))))
        .subscribe((status) => {
          const ok = status === 'SUBSCRIBED';
          setConnected(ok);
          if (!ok) return;
          void household.track({ at: Date.now() });
          // Obnovíme data, aby nechybělo nic, co se změnilo mezi načtením (nebo výpadkem) a spojením.
          refresh();
        });
      own.on('broadcast', { event: 'changed' }, refresh).subscribe();
    });
    return () => {
      closed = true;
      clearTimeout(timer);
      void supabase.removeChannel(household);
      void supabase.removeChannel(own);
    };
  }, [qc, userId, householdId]);

  const value = useMemo(() => ({ connected, online }), [connected, online]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export const useRealtime = () => useContext(RealtimeContext);
