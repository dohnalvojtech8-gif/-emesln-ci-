import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createBrothers, H, login, BROTHERS, resetDb, setupDb, teardownDb } from './helpers.js';

beforeAll(setupDb);
afterAll(teardownDb);
beforeEach(resetDb);

describe('profily a sdílení', () => {
  it('seznam členů obsahuje tři bratry bez citlivých údajů', async () => {
    await createBrothers();
    const { agent } = await login(BROTHERS[0]!.email);
    const res = await agent.get('/api/members');
    expect(res.status).toBe(200);
    expect(res.body.members).toHaveLength(3);
    for (const m of res.body.members) {
      expect(m).not.toHaveProperty('email');
      expect(m).not.toHaveProperty('settings');
    }
  });

  it('cizí profil ukazuje jen sdílené sekce; výběr konkrétního bratra funguje', async () => {
    const [adam, bedrich, cyril] = await createBrothers();
    const A = await login(BROTHERS[0]!.email);
    const B = await login(BROTHERS[1]!.email);
    const C = await login(BROTHERS[2]!.email);

    let res = await B.agent.get(`/api/members/${adam!.id}`);
    expect(res.body.profile.visibleSections).toEqual(['overview']);

    res = await A.agent
      .put('/api/profile/sharing')
      .set(H)
      .send({ finances: { visibility: 'selected', allowedUserIds: [bedrich!.id] }, overview: { visibility: 'private' } });
    expect(res.status).toBe(200);
    expect(res.body.profile.sharing.finances).toEqual({ visibility: 'selected', allowedUserIds: [bedrich!.id] });

    res = await B.agent.get(`/api/members/${adam!.id}`);
    expect(res.body.profile.visibleSections).toEqual(['finances']);
    expect(res.body.profile.overview).toBeNull();
    res = await C.agent.get(`/api/members/${adam!.id}`);
    expect(res.body.profile.visibleSections).toEqual([]);
    // Vlastník vidí vše.
    res = await A.agent.get(`/api/members/${adam!.id}`);
    expect(res.body.profile.visibleSections).toHaveLength(8);
    expect(cyril).toBeTruthy();
  });

  it('odmítne sdílení s nečlenem nebo sám se sebou', async () => {
    const [adam] = await createBrothers();
    const A = await login(BROTHERS[0]!.email);
    const self = await A.agent.put('/api/profile/sharing').set(H).send({ tasks: { visibility: 'selected', allowedUserIds: [adam!.id] } });
    expect(self.status).toBe(400);
    const stranger = await A.agent
      .put('/api/profile/sharing')
      .set(H)
      .send({ tasks: { visibility: 'selected', allowedUserIds: ['0123456789abcdef01234567'] } });
    expect(stranger.status).toBe(400);
  });

  it('úprava profilu validuje vstup a nedovolí měnit cizí pole', async () => {
    await createBrothers();
    const A = await login(BROTHERS[0]!.email);
    expect((await A.agent.patch('/api/profile').set(H).send({ firstName: '' })).status).toBe(400);
    expect((await A.agent.patch('/api/profile').set(H).send({ userId: '0123456789abcdef01234567' })).status).toBe(400);
    expect((await A.agent.patch('/api/profile').set(H).send({ settings: { language: 'cs', timezone: 'Mars/Olympus' } })).status).toBe(400);
    const ok = await A.agent.patch('/api/profile').set(H).send({ nickname: 'Adámek', bio: 'Starám se o zahradu.' });
    expect(ok.status).toBe(200);
    expect(ok.body.profile).toMatchObject({ nickname: 'Adámek', bio: 'Starám se o zahradu.' });
  });

  it('neplatné ID člena vrací 404', async () => {
    await createBrothers();
    const A = await login(BROTHERS[0]!.email);
    expect((await A.agent.get('/api/members/nesmysl')).status).toBe(404);
    expect((await A.agent.get('/api/members/0123456789abcdef01234567')).status).toBe(404);
  });

  it('neznámá API cesta vrací 404 JSON', async () => {
    await createBrothers();
    const A = await login(BROTHERS[0]!.email);
    const res = await A.agent.get('/api/neexistuje');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
