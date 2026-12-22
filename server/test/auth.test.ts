import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMember } from '../src/services/users.js';
import { app, BROTHERS, config, createBrothers, H, login, PASSWORD, resetDb, setupDb, teardownDb } from './helpers.js';

beforeAll(setupDb);
afterAll(teardownDb);
beforeEach(resetDb);

describe('účty a přihlášení', () => {
  it('vytvoří tři účty a čtvrtý odmítne', async () => {
    await createBrothers();
    await expect(
      createMember({ email: 'dalsi@test.cz', password: PASSWORD, firstName: 'X', lastName: 'Y' }, config.MAX_MEMBERS),
    ).rejects.toThrow(/maximální počet/);
  });

  it('odmítne duplicitní e-mail a krátké heslo', async () => {
    await createMember({ ...BROTHERS[0]!, password: PASSWORD }, 3);
    await expect(createMember({ ...BROTHERS[0]!, password: PASSWORD }, 3)).rejects.toThrow(/už existuje/);
    await expect(createMember({ ...BROTHERS[1]!, password: 'kratke' }, 3)).rejects.toThrow(/Neplatná data/);
  });

  it('přihlásí všechny tři bratry a vrátí jejich profil', async () => {
    await createBrothers();
    for (const b of BROTHERS) {
      const { agent, user } = await login(b.email);
      expect(user).toMatchObject({ email: b.email, firstName: b.firstName });
      const me = await agent.get('/api/auth/me');
      expect(me.status).toBe(200);
      expect(me.body.user.email).toBe(b.email);
      expect(me.body.user).not.toHaveProperty('passwordHash');
    }
  });

  it('nastaví bezpečnou cookie relace', async () => {
    await createBrothers();
    const res = await request(app()).post('/api/auth/login').set(H).send({ email: BROTHERS[0]!.email, password: PASSWORD });
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });

  it('odmítne špatné heslo i neexistující účet stejnou chybou', async () => {
    await createBrothers();
    const a = await request(app()).post('/api/auth/login').set(H).send({ email: BROTHERS[0]!.email, password: 'spatne-heslo-123' });
    const b = await request(app()).post('/api/auth/login').set(H).send({ email: 'nikdo@test.cz', password: 'spatne-heslo-123' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  it('bez přihlášení vrací 401 a bez bezpečnostní hlavičky 403', async () => {
    expect((await request(app()).get('/api/members')).status).toBe(401);
    expect((await request(app()).get('/api/auth/me')).status).toBe(401);
    const res = await request(app()).post('/api/auth/login').send({ email: 'a@b.cz', password: 'x' });
    expect(res.status).toBe(403);
  });

  it('po odhlášení je relace neplatná', async () => {
    await createBrothers();
    const { agent, cookie } = await login(BROTHERS[0]!.email);
    expect((await agent.post('/api/auth/logout').set(H)).status).toBe(204);
    const res = await request(app()).get('/api/auth/me').set('Cookie', cookie);
    expect(res.status).toBe(401);
  });

  it('změna hesla odhlásí ostatní zařízení a staré heslo přestane platit', async () => {
    await createBrothers();
    const email = BROTHERS[0]!.email;
    const first = await login(email);
    const second = await login(email);
    const bad = await first.agent.post('/api/auth/password').set(H).send({ currentPassword: 'spatne-heslo', newPassword: 'nove-heslo-12345' });
    expect(bad.status).toBe(400);
    const ok = await first.agent.post('/api/auth/password').set(H).send({ currentPassword: PASSWORD, newPassword: 'nove-heslo-12345' });
    expect(ok.status).toBe(204);
    expect((await first.agent.get('/api/auth/me')).status).toBe(200);
    expect((await second.agent.get('/api/auth/me')).status).toBe(401);
    await expect(login(email)).rejects.toThrow();
    await expect(login(email, 'nove-heslo-12345')).resolves.toBeTruthy();
  });

  it('health endpoint hlásí stav databáze', async () => {
    const res = await request(app()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: true });
  });
});
