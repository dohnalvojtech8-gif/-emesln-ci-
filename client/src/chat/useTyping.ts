import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../api/supabase';

const SHOW = 4000;
const SEND_EVERY = 2000;

/** „Píše…“: posílá se jen mezi účastníky konverzace, nikam se neukládá. */
export function useTyping(conversation: string, userId: string) {
  const [typing, setTyping] = useState<string[]>([]);
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const sent = useRef(0);

  useEffect(() => {
    let closed = false;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const stop = (id: string) => setTyping((list) => list.filter((x) => x !== id));
    const room = supabase.channel(`chat:${conversation}`, { config: { private: true } });
    room.on('broadcast', { event: 'typing' }, ({ payload }: { payload?: { user?: unknown; on?: unknown } }) => {
      const id = payload?.user;
      if (typeof id !== 'string' || id === userId) return;
      clearTimeout(timers.get(id));
      if (payload?.on === false) return stop(id);
      setTyping((list) => (list.includes(id) ? list : [...list, id]));
      timers.set(id, setTimeout(() => stop(id), SHOW));
    });
    void supabase.realtime.setAuth().then(() => {
      if (closed) return;
      room.subscribe((status) => {
        channel.current = status === 'SUBSCRIBED' ? room : null;
      });
    });
    return () => {
      closed = true;
      channel.current = null;
      for (const t of timers.values()) clearTimeout(t);
      void supabase.removeChannel(room);
    };
  }, [conversation, userId]);

  /** Hlásí psaní nejvýš jednou za dvě vteřiny; `false` ho hned ukončí (zpráva odešla). */
  const notify = useCallback(
    (on: boolean) => {
      const now = Date.now();
      if (on && now - sent.current < SEND_EVERY) return;
      sent.current = on ? now : 0;
      void channel.current?.send({ type: 'broadcast', event: 'typing', payload: { user: userId, on } });
    },
    [userId],
  );
  return { typing, notify };
}
