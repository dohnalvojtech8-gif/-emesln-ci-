import type { Server as HttpServer } from 'node:http';
import { parseCookie } from 'cookie';
import { Server } from 'socket.io';
import type { Config } from '../config.js';
import { resolveSession, SESSION_COOKIE } from '../services/sessions.js';
import { bus, type RealtimeEvent } from './events.js';

const HOUSEHOLD_ROOM = 'household';
const userRoom = (id: string) => `user:${id}`;

/**
 * Živá synchronizace přes Socket.IO. Připojit se smí jen přihlášený člen
 * (ověření relace z httpOnly cookie). Každý uživatel je ve své místnosti
 * a v místnosti domácnosti; události se doručují jen oprávněným.
 */
export function attachRealtime(httpServer: HttpServer, config: Config) {
  const io = new Server(httpServer, {
    cors: config.NODE_ENV === 'production' ? undefined : { origin: config.CLIENT_ORIGIN, credentials: true },
    serveClient: false,
  });

  const online = new Map<string, number>();
  const broadcastPresence = () => io.to(HOUSEHOLD_ROOM).emit('presence', { online: [...online.keys()] });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookie(socket.handshake.headers.cookie ?? '');
      const resolved = await resolveSession(cookies[SESSION_COOKIE]);
      if (!resolved) return next(new Error('UNAUTHORIZED'));
      socket.data.userId = String(resolved.user._id);
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    void socket.join([HOUSEHOLD_ROOM, userRoom(userId)]);
    online.set(userId, (online.get(userId) ?? 0) + 1);
    broadcastPresence();
    socket.on('disconnect', () => {
      const n = (online.get(userId) ?? 1) - 1;
      if (n <= 0) online.delete(userId);
      else online.set(userId, n);
      broadcastPresence();
    });
  });

  const onEvent = (event: RealtimeEvent) => {
    const target = event.audience === 'household' ? io.to(HOUSEHOLD_ROOM) : io.to(event.audience.map(userRoom));
    target.emit(event.type, event.payload);
  };
  bus.on('event', onEvent);

  return {
    io,
    close: async () => {
      bus.off('event', onEvent);
      await io.close();
    },
  };
}
