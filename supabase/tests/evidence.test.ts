import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

let db: pg.Client;
let petr: string, jan: string, tomas: string, cizi: string;

const KC = 100;
const today = (shift = 0) => new Date(Date.now() + shift * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
const one = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
const insert = (user: string, table: string, row: Record<string, unknown>) => {
  const keys = Object.keys(row);
  return one(user, `insert into ${table} (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(row)).then((r) => r.id as string);
};
const file = (user: string, row: Record<string, unknown> = {}) =>
  insert(user, 'files', { title: 'Smlouva', path: `${user}/${Math.random()}.pdf`, mime: 'application/pdf', size: 100, ...row });
const sees = async (user: string, table: string, id: string) => (await as(db, user, `select 1 from ${table} where id = $1`, [id])).length === 1;
const whoSees = async (table: string, id: string) => {
  const out: boolean[] = [];
  for (const u of [petr, jan, tomas, cizi]) out.push(await sees(u, table, id));
  return out;
};
const inbox = async (user: string) => as(db, user, 'select type, title, body, link from notifications order by created_at, title');
const clearInbox = () => db.query('delete from notifications');
const householdId = async (user: string) => (await one(user, 'select household_id id from household_members where user_id = $1', [user])).id as string;

beforeAll(async () => {
  db = await freshDb('evidence');
  petr = await signUp(db, 'petr@test.cz', 'Petr');
  jan = await signUp(db, 'jan@test.cz', 'Jan');
  tomas = await signUp(db, 'tomas@test.cz', 'Tomáš');
  cizi = await signUp(db, 'cizi@test.cz', 'Cizí');
  await as(db, petr, `select create_household('Novákovi')`);
  for (const [u, e] of [[jan, 'jan@test.cz'], [tomas, 'tomas@test.cz']] as const) {
    const { token } = await one(petr, 'select create_invitation($1) token', [e]);
    await as(db, u, 'select accept_invitation($1)', [token]);
  }
  await as(db, cizi, `select create_household('Jiná')`);
});
afterAll(() => db?.end());

const list = (user: string, shared = true) => one(user, 'select open_list($1) id', [shared]).then((r) => r.id as string);
const add = (user: string, purchase: string, name: string, o: Record<string, unknown> = {}) => insert(user, 'purchase_items', { purchase_id: purchase, name, ...o });
const finish = (user: string, id: string, o: { total?: number | null; shares?: unknown[]; paid?: unknown[]; day?: string; shop?: string } = {}) =>
  one(user, 'select finish_purchase($1, $2, $3, $4, $5, $6) id', [id, o.total === undefined ? 300 * KC : o.total, o.day ?? today(), o.shop ?? 'Albert', JSON.stringify(o.shares ?? []), JSON.stringify(o.paid ?? [])]);
const each = (amount: number) => [petr, jan, tomas].map((user_id) => ({ user_id, amount: amount * KC }));
const names = async (user: string, id: string) => (await as(db, user, 'select name from purchase_items where purchase_id = $1 order by created_at, name', [id])).map((r) => r.name);

describe('nákupní seznam', () => {
  it('nepřihlášený nemá přístup', async () => {
    for (const t of ['purchases', 'purchase_items', 'product_prints', 'items', 'repairs', 'shopping_suggestions(true)', 'open_list(true)'])
      await expect(as(db, null, `select * from ${t}`), t).rejects.toThrow(/permission denied/);
  });

  it('společný seznam je jeden pro všechny, vlastní vidí jen majitel', async () => {
    const shared = await list(petr);
    expect(await list(jan)).toBe(shared);
    const item = await add(jan, shared, 'Máslo', { price: 55 * KC });
    expect(await whoSees('purchase_items', item)).toEqual([true, true, true, false]);
    await as(db, tomas, 'update purchase_items set price = 6000, bought = true where id = $1', [item]);
    expect(await one(petr, 'select price::int, bought from purchase_items where id = $1', [item])).toEqual({ price: 6000, bought: true });
    const own = await list(jan, false);
    const secret = await add(jan, own, 'Dárek');
    expect(await whoSees('purchases', own)).toEqual([false, true, false, false]);
    expect(await whoSees('purchase_items', secret)).toEqual([false, true, false, false]);
    await expect(add(petr, own, 'x')).rejects.toThrow(/row-level security/);
    await expect(add(cizi, shared, 'x')).rejects.toThrow(/row-level security/);
    await expect(add(jan, shared, 'x', { for_user_id: cizi })).rejects.toThrow(/jen členy/);
  });

  it('dokončení: vznikne společný výdaj s podíly a příspěvky, nekoupené zůstane na seznamu', async () => {
    const id = await list(petr);
    await add(petr, id, 'Chléb', { bought: true, price: 40 * KC });
    await add(petr, id, 'Káva');
    await finish(petr, id, { shares: each(100), paid: [{ user_id: jan, amount: 100 * KC }] });
    const p = await one(jan, 'select status, total::int, bought_by, transaction_id from purchases where id = $1', [id]);
    expect(p).toMatchObject({ status: 'done', total: 300 * KC, bought_by: petr });
    const shares = await as(db, tomas, 'select user_id, status from share_status where transaction_id = $1', [p.transaction_id]);
    expect(Object.fromEntries(shares.map((s) => [s.user_id, s.status]))).toEqual({ [petr]: 'paid', [jan]: 'paid', [tomas]: 'unpaid' });
    const next = await list(tomas);
    expect(next).not.toBe(id);
    expect(await names(tomas, next)).toEqual(['Káva']);
    expect(await names(tomas, id)).toEqual(['Máslo', 'Chléb']);
    await expect(finish(petr, id, { shares: each(100) })).rejects.toThrow(/už je dokončený/);
  });

  it('podíly musí sedět na částku a cizí domácnost nic nedokončí', async () => {
    const id = await list(petr);
    await expect(finish(petr, id, { shares: each(50) })).rejects.toThrow();
    await expect(finish(cizi, id, { shares: each(100) })).rejects.toThrow(/nebyl nalezen/);
    expect(await one(petr, 'select status from purchases where id = $1', [id])).toEqual({ status: 'open' });
  });

  it('vlastní nákup je soukromý výdaj; bez ceny výdaj nevznikne', async () => {
    const id = await list(jan, false);
    await finish(jan, id, { total: 200 * KC });
    const { transaction_id: tx } = await one(jan, 'select transaction_id from purchases where id = $1', [id]);
    expect(await whoSees('transactions', tx)).toEqual([false, true, false, false]);
    const next = await list(jan, false);
    await expect(finish(jan, next, { total: null })).rejects.toThrow(/Zaškrtněte/);
    await as(db, jan, 'update purchase_items set bought = true where purchase_id = $1', [next]);
    await finish(jan, next, { total: null });
    expect(await one(jan, 'select status, transaction_id from purchases where id = $1', [next])).toEqual({ status: 'done', transaction_id: null });
  });

  it('zrušit nákup smí ten, kdo nakupoval, nebo správce; výdaj se stornuje', async () => {
    const id = await list(jan);
    await add(jan, id, 'Sůl', { bought: true });
    await finish(jan, id, { shares: each(100) });
    await expect(as(db, tomas, `select cancel_purchase($1, 'omyl')`, [id])).rejects.toThrow(/správce/);
    await expect(as(db, tomas, `update purchases set status = 'cancelled' where id = $1`, [id])).rejects.toThrow(/permission denied/);
    await as(db, jan, `select cancel_purchase($1, 'omyl')`, [id]);
    expect(await one(jan, 'select p.status, t.status::text tx from purchases p join transactions t on t.id = p.transaction_id where p.id = $1', [id])).toEqual({ status: 'cancelled', tx: 'cancelled' });
  });

  it('kdo přidává ve chvíli, kdy druhý nákup dokončí, o položku nepřijde', async () => {
    const list = (await one(petr, 'select open_list(true) id')).id;
    const { id: bread } = await one(petr, `insert into purchase_items (purchase_id, name, price, bought) values ($1, 'Chleba', 4000, true) returning id`, [list]);
    await as(db, petr, 'select finish_purchase($1, 4000, $2, p_shares => $3)', [list, today(), JSON.stringify([{ user_id: petr, amount: 4000 }])]);
    const { purchase_id } = await one(jan, `insert into purchase_items (purchase_id, name) values ($1, 'Pozdní mléko') returning purchase_id`, [list]);
    expect(purchase_id).toBe((await one(petr, 'select open_list(true) id')).id);
    expect(purchase_id).not.toBe(list);
    await expect(as(db, jan, 'update purchase_items set price = 1 where id = $1', [bread])).rejects.toThrow(/už je dokončený/);
    await expect(as(db, jan, 'delete from purchase_items where id = $1', [bread])).rejects.toThrow(/už je dokončený/);
    await as(db, petr, `delete from purchase_items where purchase_id = $1`, [purchase_id]);
  });
  it('návrhy vycházejí z vlastní historie a nenabízejí, co už na seznamu je', async () => {
    for (const ago of [21, 14, 8]) {
      const id = await list(petr);
      await as(db, petr, 'delete from purchase_items where purchase_id = $1', [id]);
      await add(petr, id, ago === 14 ? 'mléko' : 'Mléko', { bought: true, price: 25 * KC });
      if (ago === 21) await add(petr, id, 'Baterie', { bought: true });
      await finish(petr, id, { day: today(-ago), shares: each(100) });
    }
    const rows = await as(db, jan, 'select name, price::int, times, every_days, due from shopping_suggestions(true)');
    expect(rows[0]).toEqual({ name: 'Mléko', price: 25 * KC, times: 3, every_days: 7, due: true });
    expect(rows.find((r) => r.name === 'Baterie')).toMatchObject({ times: 1, every_days: null, due: false });
    await add(jan, await list(jan), 'MLEKO');
    expect((await as(db, jan, 'select name from shopping_suggestions(true)')).map((r) => r.name)).not.toContain('Mléko');
    expect((await as(db, cizi, 'select * from shopping_suggestions(true)')).length).toBe(0);
  });

  it('otisky fotek zůstávají v domácnosti a drží se jich jen pár', async () => {
    const print = Array.from({ length: 64 }, (_, i) => i / 64);
    for (let i = 0; i < 8; i++) await insert(jan, 'product_prints', { name: i % 2 ? 'Rýže' : 'ryze', print });
    expect((await as(db, petr, 'select 1 from product_prints')).length).toBe(6);
    expect((await as(db, cizi, 'select 1 from product_prints')).length).toBe(0);
  });
});

describe('majetek a opravy', () => {
  it('osobní věc: ukázat jde, měnit ji smí jen vlastník; společnou i správce', async () => {
    const own = await insert(jan, 'items', { title: 'Kolo', visibility: 'shared' });
    expect(await whoSees('items', own)).toEqual([true, true, true, false]);
    expect((await as(db, petr, `update items set title = 'x' where id = $1 returning id`, [own])).length).toBe(0);
    const common = await insert(jan, 'items', { title: 'Sekačka', visibility: 'shared', household_id: await householdId(jan) });
    expect((await as(db, petr, `update items set title = 'Sekačka 2' where id = $1 returning id`, [common])).length).toBe(1);
    expect((await as(db, tomas, `update items set title = 'x' where id = $1 returning id`, [common])).length).toBe(0);
    await as(db, jan, `update items set status = 'sold', gone_on = current_date, sold_price = 100 where id = $1`, [own]);
    await expect(as(db, jan, `update items set status = 'owned' where id = $1`, [own])).rejects.toThrow(/check constraint/);
    await expect(insert(cizi, 'items', { title: 'x', visibility: 'shared', household_id: await householdId(jan) })).rejects.toThrow(/row-level security/);
  });

  it('oprava: odpovědný ji vidí, smí měnit a dostane upozornění; je v kalendáři', async () => {
    await clearInbox();
    const secret = await insert(petr, 'items', { title: 'Trezor' });
    await expect(insert(jan, 'repairs', { title: 'x', item_id: secret })).rejects.toThrow(/nebyla nalezena/);
    await expect(insert(jan, 'repairs', { title: 'x', responsible_id: tomas })).rejects.toThrow(/musí ji vidět/);
    const id = await insert(jan, 'repairs', { title: 'Kotel', planned_on: today(3), responsible_id: tomas, visibility: 'selected', allowed_user_ids: [petr] });
    expect(await whoSees('repairs', id)).toEqual([true, true, true, false]);
    expect((await inbox(tomas)).map((n) => n.title)).toEqual(['Máš na starosti: Kotel']);
    expect((await as(db, petr, `update repairs set title = 'x' where id = $1 returning id`, [id])).length).toBe(0);
    await as(db, tomas, `update repairs set status = 'done', done_on = $2, cost = 5000 where id = $1`, [id, today()]);
    expect((await inbox(jan)).map((n) => n.title)).toEqual(['Opraveno: Kotel']);
    expect(await as(db, jan, `select day::text, done from calendar_items($1, $2) where source = 'repair'`, [today(-1), today(5)])).toEqual([{ day: today(), done: true }]);
    const photo = await file(tomas, { entity_type: 'repair', entity_id: id, mime: 'image/jpeg' });
    expect(await whoSees('files', photo)).toEqual([true, true, true, false]);
  });

  it('odchod člena: opravy ho přestanou mít, osobní věci mu zůstanou', async () => {
    const forTomas = await insert(jan, 'repairs', { title: 'Plot', visibility: 'selected', allowed_user_ids: [tomas], responsible_id: tomas });
    const own = await insert(tomas, 'items', { title: 'Telefon' });
    await as(db, petr, 'delete from household_members where user_id = $1', [tomas]);
    expect(await one(jan, 'select visibility, responsible_id from repairs where id = $1', [forTomas])).toEqual({ visibility: 'private', responsible_id: null });
    expect([await sees(tomas, 'repairs', forTomas), await sees(tomas, 'items', own)]).toEqual([false, true]);
    await db.query('delete from auth.users where id = $1', [tomas]);
    expect((await db.query('select 1 from items where id = $1', [own])).rowCount).toBe(0);
  });
});
