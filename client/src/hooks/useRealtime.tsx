import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';

interface RealtimeValue {
  connected: boolean;
  online: Set<string>;
  /** Počet nových společných událostí od poslední návštěvy historie. */
  unseenActivity: number;
  markActivitySeen: () => void;
}

const RealtimeContext = createContext<RealtimeValue>({
  connected: false,
  online: new Set(),
  unseenActivity: 0,
  markActivitySeen: () => undefined,
});

/** Živé spojení se serverem (Socket.IO): přítomnost členů a okamžitá synchronizace dat. */
export function RealtimeProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const qc = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [unseenActivity, setUnseen] = useState(0);

  useEffect(() => {
    const socket: Socket = io({ withCredentials: true, transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      setConnected(true);
      // Po výpadku spojení obnovíme data, aby nic nechybělo.
      void qc.invalidateQueries();
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('presence', (p: { online: string[] }) => setOnline(new Set(p.online)));
    socket.on('audit:new', () => {
      setUnseen((n) => n + 1);
      void qc.invalidateQueries({ queryKey: ['audit'] });
      void qc.invalidateQueries({ queryKey: ['members'] });
    });
    return () => {
      socket.close();
    };
  }, [qc, userId]);

  return (
    <RealtimeContext.Provider value={{ connected, online, unseenActivity, markActivitySeen: () => setUnseen(0) }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export const useRealtime = () => useContext(RealtimeContext);
