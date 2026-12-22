import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attachRealtime } from '../src/realtime/socket.js';
import { app, BROTHERS, config, createBrothers, H, login, setupDb, teardownDb } from './helpers.js';

let server: Server;
let realtime: ReturnType<typeof attachRealtime>;
let url: string;

beforeAll(async () => {
  await setupDb();
  await createBrothers();
  server = createServer(app());
  realtime = attachRealtime(server, config);
  await new Promise<void>((r) => server.listen(0, r));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await realtime.close();
  server.close();
  await teardownDb();
});

const open = (cookie?: string) =>
  connect(url, { transports: ['websocket'], extraHeaders: cookie ? { Cookie: cookie } : {}, reconnection: false });

describe('živá synchronizace', () => {
  it('nepřihlášené připojení odmítne', async () => {
    const s = open();
    const err = await new Promise<Error>((r) => s.on('connect_error', r));
    expect(err.message).toBe('UNAUTHORIZED');
    s.close();
  });

  it('hlásí přítomnost členů a doručuje společné události všem, soukromé jen vlastníkovi', async () => {
    const A = await login(BROTHERS[0]!.email);
    const B = await login(BROTHERS[1]!.email);
    const sa: Socket = open(A.cookie);
    const presence = new Promise<{ online: string[] }>((r) => sa.on('presence', r));
    await new Promise<void>((r) => sa.on('connect', () => r()));
    expect((await presence).online).toContain(A.user.id);

    const sb: Socket = open(B.cookie);
    await new Promise<void>((r) => sb.on('connect', () => r()));

    const bEvents: unknown[] = [];
    sb.on('audit:new', (e) => bEvents.push(e));
    const aShared = new Promise((r) => sa.on('audit:new', r));

    // Soukromá změna A – B ji nesmí dostat.
    await A.agent.patch('/api/profile').set(H).send({ bio: 'tajné' });
    // Společná změna A – dostanou oba.
    await A.agent.patch('/api/profile').set(H).send({ nickname: 'Nový' });
    await aShared;
    await new Promise((r) => setTimeout(r, 300));
    expect(bEvents).toHaveLength(1);
    sa.close();
    sb.close();
  });
});
