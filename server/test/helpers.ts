import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { connectDb } from '../src/db.js';
import { createMember } from '../src/services/users.js';

export const config = loadConfig({
  ...process.env,
  NODE_ENV: 'test',
  MONGODB_URI:
    (process.env.TEST_MONGODB_URI ?? 'mongodb://localhost:27017') .replace(/\/$/, '') + `/nas-domov-test-${randomUUID().slice(0, 8)}`,
});

export async function setupDb() {
  await connectDb(config.MONGODB_URI);
}

export async function teardownDb() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

/** Vyčistí všechny kolekce (přímo přes driver – obchází ochranu auditních záznamů záměrně jen v testech). */
export async function resetDb() {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

export const app = () => createApp(config, { clientDist: '/nonexistent' });

export const PASSWORD = 'heslo-pro-test-123';

export const BROTHERS = [
  { email: 'adam@test.cz', firstName: 'Adam', lastName: 'Dům', nickname: 'Ada' },
  { email: 'bedrich@test.cz', firstName: 'Bedřich', lastName: 'Dům', nickname: 'Béďa' },
  { email: 'cyril@test.cz', firstName: 'Cyril', lastName: 'Dům', nickname: 'Cyda' },
];

export async function createBrothers() {
  const out = [];
  for (const b of BROTHERS) out.push(await createMember({ ...b, password: PASSWORD }, config.MAX_MEMBERS));
  return out.map((r) => ({ id: String(r.user._id), email: r.user.email }));
}

/** Přihlásí uživatele a vrátí agenta se session cookie a CSRF hlavičkou. */
export async function login(email: string, password = PASSWORD) {
  const agent = request.agent(app());
  const res = await agent.post('/api/auth/login').set('X-Requested-With', 'nas-domov').send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed ${res.status} ${JSON.stringify(res.body)}`);
  const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  return { agent, cookie, user: res.body.user as { id: string } };
}

export const H = { 'X-Requested-With': 'nas-domov' };
