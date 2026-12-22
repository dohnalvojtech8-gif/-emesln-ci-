import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

let db: pg.Client;
let petr: string, jan: string, cizi: string;
let food: string, rent: string;
const KC = 100;
const one = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
const add = (user: string, fields: Record<string, unknown>) => {
  const all: Record<string, unknown> = { type: 'expense', title: 'x', ...fields };
  const keys = Object.keys(all);
  return one(user, `insert into transactions (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(all)).then((r) => r.id as string);
};
const report = async (user: string, scope: string, from = '2026-03-01', to = '2026-03-31', step = 'day') =>
  (await one(user, `select report($1, $2, $3, $4, '2026-02-01', '2026-02-28') r`, [scope, from, to, step])).r;
const records = async (user: string, scope: string, extra = '', params: unknown[] = []) =>
  (await one(user, `select report_records($1, '2026-03-01', '2026-03-31'${extra}) r`, [scope, ...params])).r;

beforeAll(async () => {
  db = await freshDb('prehledy');
  petr = await signUp(db, 'petr@test.cz', 'Petr');
  jan = await signUp(db, 'jan@test.cz', 'Jan');
  cizi = await signUp(db, 'cizi@test.cz', 'Cizí');
  await as(db, petr, `select create_household('Novákovi')`);
  const { token } = await one(petr, `select create_invitation('jan@test.cz') token`);
  await as(db, jan, 'select accept_invitation($1)', [token]);
  await as(db, cizi, `select create_household('Jiná')`);
  const { rows } = await db.query(`select key, id from categories where key in ('rent', 'groceries')`);
  rent = rows.find((r) => r.key === 'rent').id;
  food = rows.find((r) => r.key === 'groceries').id;

  await add(petr, { type: 'income', title: 'Výplata', amount: 30000 * KC, occurred_on: '2026-03-10' });
  await add(petr, { title: 'Jídlo', amount: 1000 * KC, occurred_on: '2026-03-02', category_id: food });
  await add(petr, { title: 'Jídlo 2', amount: 500 * KC, occurred_on: '2026-03-31', category_id: food });
  await add(petr, { title: 'Únor', amount: 700 * KC, occurred_on: '2026-02-28', category_id: food });
  await add(petr, { title: 'Plán', amount: 250 * KC, status: 'planned', due_on: '2026-03-20' });
  await add(petr, { type: 'loan', title: 'Půjčka', amount: 9999 * KC, occurred_on: '2026-03-05' });
  const back = await add(petr, { title: 'Boty', amount: 2000 * KC, occurred_on: '2026-03-06' });
  await add(petr, { type: 'refund', title: 'Boty', amount: 2000 * KC, occurred_on: '2026-03-08', parent_id: back });
  // Nájem 10 000 platí Petr, Jan má polovinu a přispěl 3 000.
  const { id } = await one(petr, `select save_shared_expense('Nájem', $1, $2, '2026-03-15', '2026-03-12', $3, '', '', 'shared', '{}', null, 'expense', null) id`, [
    10000 * KC, JSON.stringify([{ user_id: petr, amount: 5000 * KC }, { user_id: jan, amount: 5000 * KC }]), rent]);
  await as(db, jan, `select add_contribution($1, $2, '2026-03-14')`, [id, 3000 * KC]);
});
afterAll(() => db?.end());

describe('součty období', () => {
  it('osobní přehled: vlastní pohyby a vlastní podíl, bez převodů a bez celé faktury', async () => {
    const r = await report(petr, 'mine');
    // 1 000 + 500 + boty 2 000 - vratka 2 000 + vlastní podíl na nájmu 5 000.
    expect(r.totals).toMatchObject({ income: 30000 * KC, expense: 6500 * KC, refunds: 2000 * KC, planned_expense: 250 * KC, incomes: 1 });
    expect(r.before).toMatchObject({ income: 0, expense: 700 * KC });
    expect(r.categories.find((c: { id: string }) => c.id === rent).amount).toBe(5000 * KC);
  });
  it('člen vidí svůj nedoplacený podíl', async () => {
    const r = await report(jan, 'mine');
    expect(r.totals.expense).toBe(3000 * KC);
    expect(r.shares_due).toBe(2000 * KC);
  });
  it('domácnost: celá faktura jednou a podíly členů', async () => {
    const r = await report(jan, 'household');
    expect(r.totals.expense).toBe(10000 * KC);
    const of = (id: string) => r.members.find((m: { user_id: string }) => m.user_id === id);
    expect(of(petr)).toMatchObject({ share: 5000 * KC, paid: 5000 * KC });
    expect(of(jan)).toMatchObject({ share: 5000 * KC, paid: 3000 * KC });
  });
  it('vývoj nemá díry a dává stejný součet', async () => {
    const r = await report(petr, 'mine');
    expect(r.series).toHaveLength(31);
    expect(r.series.reduce((a: number, d: { expense: number }) => a + d.expense, 0)).toBe(r.totals.expense);
    const months = (await one(petr, `select report_series('mine', '2025-04-01', '2026-03-31', 'month') r`)).r;
    expect(months).toHaveLength(12);
    expect(months[10]).toMatchObject({ day: '2026-02-01', expense: 700 * KC });
  });
});

describe('konkrétní záznamy', () => {
  it('sedí s číslem v přehledu a jdou po stránkách', async () => {
    const all = await records(petr, 'mine', `, 'expense', 'done'`);
    expect(all.expense).toBe(6500 * KC);
    const jidlo = await records(petr, 'mine', `, 'expense', 'done', $2`, [food]);
    expect(jidlo.rows.map((r: { title: string }) => r.title)).toEqual(['Jídlo 2', 'Jídlo']);
    const page = await records(petr, 'mine', `, 'expense', 'done', null, null, null, null, null, 1, 2`);
    expect(page.count).toBe(all.count);
    expect(page.rows).toHaveLength(2);
  });
  it('vratky a bez kategorie', async () => {
    expect((await records(petr, 'mine', `, null, null, null, null, null, null, true`)).rows.map((r: { type: string }) => r.type)).toEqual(['refund']);
    expect((await records(petr, 'mine', `, 'expense', 'done', 'none'`)).count).toBe(2);
  });
});

describe('zůstatek', () => {
  it('běží ze skutečných pohybů na vlastních účtech', async () => {
    const { id } = await one(petr, `insert into accounts (name, opening_balance) values ('Běžný', $1) returning id`, [1000 * KC]);
    await add(petr, { type: 'income', title: 'Odměna', amount: 400 * KC, occurred_on: '2026-04-02', account_id: id });
    await add(petr, { title: 'Kino', amount: 150 * KC, occurred_on: '2026-04-04', account_id: id });
    const rows = await as(db, petr, `select day::text, balance from balance_series('2026-04-01', '2026-04-05', 'day')`);
    expect(rows.map((r) => Number(r.balance) / KC)).toEqual([1400, 1400, 1250, 1250]);
    expect(rows[0]!.day).toBe('2026-04-02');
    expect(await as(db, jan, `select * from balance_series('2026-04-01', '2026-04-05', 'day')`)).toHaveLength(0);
  });
});

describe('oprávnění', () => {
  it('cizí domácnost ani nepřihlášený nic nedostane', async () => {
    expect((await report(cizi, 'household')).totals.expense).toBe(0);
    await expect(report(null as never, 'mine')).rejects.toThrow(/permission denied/);
  });
  it('statistiky člena jen s jeho souhlasem a bez názvů', async () => {
    const stats = (u: string) => one(u, `select member_report($1, '2026-03-01', '2026-03-31', 'month') r`, [petr]).then((r) => r.r);
    expect(await stats(jan)).toBeNull();
    await as(db, petr, `update profile_sharing set visibility = 'shared' where user_id = $1 and section = 'finances'`, [petr]);
    const seen = await stats(jan);
    expect(seen.totals.expense).toBe(6500 * KC);
    expect(JSON.stringify(seen)).not.toMatch(/Jídlo|Boty|Výplata/);
    // Souhlas se součty neotevírá samotné soukromé záznamy.
    expect((await as(db, jan, `select 1 from transactions where title = 'Jídlo'`))).toHaveLength(0);
    expect(await stats(cizi)).toBeNull();
  });
  it('nesmyslné období odmítne', async () => {
    await expect(report(petr, 'mine', '2026-03-31', '2026-03-01')).rejects.toThrow(/Konec období/);
    await expect(report(petr, 'mine', '2000-01-01', '2026-03-01')).rejects.toThrow(/příliš dlouhé/);
  });
});
