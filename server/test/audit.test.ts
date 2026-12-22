import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuditLogModel } from '../src/models/AuditLog.js';
import { BROTHERS, createBrothers, H, login, resetDb, setupDb, teardownDb } from './helpers.js';

beforeAll(setupDb);
afterAll(teardownDb);
beforeEach(resetDb);

describe('auditní historie', () => {
  it('záznamy nelze upravit ani smazat přes aplikaci', async () => {
    await createBrothers();
    const entry = await AuditLogModel.findOne();
    expect(entry).toBeTruthy();
    await expect(AuditLogModel.updateOne({ _id: entry!._id }, { summary: 'přepsáno' })).rejects.toThrow(/nelze/);
    await expect(AuditLogModel.findOneAndUpdate({ _id: entry!._id }, { summary: 'x' })).rejects.toThrow(/nelze/);
    await expect(AuditLogModel.deleteOne({ _id: entry!._id })).rejects.toThrow(/nelze/);
    await expect(AuditLogModel.deleteMany({})).rejects.toThrow(/nelze/);
    await expect(entry!.deleteOne()).rejects.toThrow(/nelze/);
    entry!.summary = 'přepsáno';
    await expect(entry!.save()).rejects.toThrow(/nelze/);
    expect((await AuditLogModel.findById(entry!._id))!.summary).not.toBe('přepsáno');
  });

  it('zaznamená původní a novou hodnotu změny', async () => {
    await createBrothers();
    const A = await login(BROTHERS[0]!.email);
    await A.agent.patch('/api/profile').set(H).send({ nickname: 'Adámek' });
    const entry = await AuditLogModel.findOne({ entityType: 'profile', operation: 'update' }).lean();
    expect(entry).toMatchObject({ scope: 'shared', before: { nickname: 'Ada' }, after: { nickname: 'Adámek' } });
    expect(entry!.eventId).toMatch(/[0-9a-f-]{36}/);
  });

  it('soukromá historie je vidět jen jejímu vlastníkovi', async () => {
    const [adam] = await createBrothers();
    const A = await login(BROTHERS[0]!.email);
    const B = await login(BROTHERS[1]!.email);
    await A.agent.patch('/api/profile').set(H).send({ settings: { language: 'cs', timezone: 'Europe/London' } });

    const mine = await A.agent.get('/api/audit?scope=private');
    expect(mine.body.items.some((i: { summary: string }) => i.summary === 'Úprava osobních nastavení')).toBe(true);

    const theirs = await B.agent.get('/api/audit');
    expect(theirs.status).toBe(200);
    for (const item of theirs.body.items as { scope: string; userId: string }[]) {
      if (item.scope === 'private') expect(item.userId).not.toBe(adam!.id);
    }
    // Společné události (nový člen) vidí všichni.
    expect(theirs.body.items.filter((i: { entityType: string }) => i.entityType === 'user')).toHaveLength(3);
  });

  it('stránkování historie', async () => {
    await createBrothers();
    const A = await login(BROTHERS[0]!.email);
    const res = await A.agent.get('/api/audit?limit=2&page=1');
    expect(res.body.items).toHaveLength(2);
    expect(res.body.total).toBeGreaterThan(2);
    expect((await A.agent.get('/api/audit?limit=1000')).status).toBe(400);
  });
});
