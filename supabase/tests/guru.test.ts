import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

let db: pg.Client;
let petr: string, jan: string, eva: string;
const cat: Record<string, string> = {};
const KC = 100;
let today: string;

const one = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
/** Den vůči dnešku. */
const ago = (days: number) => {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};
/** Den v měsíci, který je o `back` měsíců zpátky. */
const inMonth = (back: number, day: number) => {
  const d = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - back);
  return `${d.toISOString().slice(0, 7)}-${String(day).padStart(2, '0')}`;
};
const add = (user: string, fields: Record<string, unknown>) => {
  const all: Record<string, unknown> = { type: 'expense', title: 'x', ...fields };
  const keys = Object.keys(all);
  return one(user, `insert into transactions (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(all)).then((r) => r.id as string);
};
const guru = async (user: string, scope = 'mine') => (await one(user, 'select guru($1) r', [scope])).r;
const notes = (user: string) => as(db, user, `select title, body, link from notifications where type = 'guru' order by created_at`);

beforeAll(async () => {
  db = await freshDb('guru');
  petr = await signUp(db, 'petr@test.cz', 'Petr');
  jan = await signUp(db, 'jan@test.cz', 'Jan');
  eva = await signUp(db, 'eva@test.cz', 'Eva');
  await as(db, petr, `select create_household('Novákovi')`);
  const { token } = await one(petr, `select create_invitation('jan@test.cz') token`);
  await as(db, jan, 'select accept_invitation($1)', [token]);
  await as(db, eva, `select create_household('Jiná')`);
  for (const r of (await db.query('select key, id from categories where key is not null')).rows) cat[r.key] = r.id;
  today = (await db.query(`select private.today()::text d`)).rows[0].d;
});
afterAll(() => db?.end());

describe('bezpečně volné peníze', () => {
  it('příklad ze zadání: 30 000 − 12 000 − 5 000 − 8 000 = 5 000', async () => {
    const account = (await one(petr, `insert into accounts (name, opening_balance) values ('Běžný', $1) returning id`, [30000 * KC + 15000 * KC])).id;
    // 90 dní po stejné částce: 15 000 Kč za 90 dní, tedy na 30 dní 5 000 Kč.
    for (let i = 0; i < 90; i += 9) await add(petr, { title: 'Jídlo', amount: 1500 * KC, occurred_on: ago(i === 0 ? 0 : i), category_id: cat.groceries, account_id: account });
    await add(petr, { title: 'Den 90', amount: 1, occurred_on: ago(89), category_id: cat.groceries });
    await add(petr, { title: 'Pojištění', amount: 12000 * KC, status: 'planned', due_on: ago(-10) });
    await add(petr, { title: 'Až za dva měsíce', amount: 700 * KC, status: 'planned', due_on: ago(-60) });
    await as(db, petr, 'update guru_settings set reserve = $1', [8000 * KC]);
    const { money: m } = await guru(petr);
    expect(m).toMatchObject({ balance: 30000 * KC, upcoming: 12000 * KC, reserve: 8000 * KC, own_reserve: true, covered: 0 });
    expect(m.until).toBe(ago(-29));
    expect(m.items.map((i: { title: string }) => i.title)).toEqual(['Pojištění']);
    expect(m.expected).toBe(5000 * KC);
    expect(m.safe).toBe(5000 * KC);
    expect(m.ready).toBe(m.safe + m.reserve);
  });

  it('počítá vlastní podíl na společné faktuře a dluh po splatnosti, cizí podíl ne', async () => {
    const before = (await guru(petr)).money.upcoming;
    await as(db, jan, `select save_shared_expense('Nájem', $1, $2, $3, null, $4, '', '', 'shared', '{}', null, 'expense', null)`, [
      10000 * KC, JSON.stringify([{ user_id: petr, amount: 4000 * KC }, { user_id: jan, amount: 6000 * KC }]), ago(-5), cat.rent]);
    await add(petr, { type: 'liability', title: 'Dluh', amount: 1000 * KC, status: 'planned', due_on: ago(3) });
    const { money: m } = await guru(petr);
    expect(m.upcoming - before).toBe(5000 * KC);
    expect(m.items.map((i: { kind: string }) => i.kind).sort()).toEqual(['bill', 'debt', 'share']);
  });

  it('spořicí účet kryje rezervu, ale nezvyšuje peníze k utracení', async () => {
    const before = (await guru(petr)).money;
    await as(db, petr, `insert into accounts (name, kind, opening_balance) values ('Spořicí', 'savings', $1)`, [5000 * KC]);
    const after = (await guru(petr)).money;
    expect(after.balance).toBe(before.balance);
    expect(after.ready).toBe(before.ready);
    expect(after.safe - before.safe).toBe(5000 * KC);
  });

  it('peníze odložené na vlastní cíl nejsou volné', async () => {
    const before = (await guru(petr)).money.safe;
    const { id } = await one(petr, `insert into goals (title, target) values ('Dovolená', $1) returning id`, [20000 * KC]);
    await as(db, petr, 'insert into goal_entries (goal_id, amount) values ($1, $2)', [id, 2000 * KC]);
    expect((await guru(petr)).money.safe).toBe(before - 2000 * KC);
  });

  it('nikdo jiný se k číslům nedostane', async () => {
    await expect(as(db, jan, 'select * from private.own_balances($1)', [petr])).rejects.toThrow(/Cizí účty/);
    expect((await one(jan, 'select private.guru_money($1) r', [jan])).r.balance).toBe(0);
    expect(await as(db, jan, 'select * from guru_settings')).toHaveLength(1);
    expect((await guru(eva)).months).toEqual([]);
  });
});

describe('příjmy a výdaje', () => {
  let user: string;
  beforeAll(async () => {
    user = eva;
    // Šest celých měsíců: kolísavý příjem ze stejné práce, jednou dar a jednou velká oprava auta.
    const pay = [10000, 30000, 12000, 28000, 11000, 35000];
    for (let m = 6; m >= 1; m--) {
      await add(user, { type: 'income', title: 'Brigáda', amount: pay[6 - m]! * KC, occurred_on: inMonth(m, 1), category_id: cat.salary });
      for (const d of [2, 9, 16, 23]) await add(user, { title: 'Jídlo', amount: 1000 * KC, occurred_on: inMonth(m, d), category_id: cat.groceries });
      await add(user, { title: 'Káva', amount: 60 * KC, occurred_on: inMonth(m, 5), category_id: cat.restaurants });
    }
    await add(user, { type: 'income', title: 'Dar od babičky', amount: 50000 * KC, occurred_on: inMonth(2, 10), category_id: cat.gift });
    await add(user, { title: 'Oprava auta', amount: 15000 * KC, occurred_on: inMonth(2, 12), category_id: cat.car });
  });

  it('dar není pravidelný příjem a plán stojí na slabších měsících', async () => {
    const g = await guru(user);
    const of = (t: string) => g.sources.find((s: { title: string }) => s.title === t);
    expect(of('Brigáda')).toMatchObject({ kind: 'repeated', months: 6 });
    expect(of('Dar od babičky').kind).toBe('once');
    expect(g.money.stability).toBe('irregular');
    expect(g.money.average_income).toBe(21000 * KC);
    expect(g.money.careful_income).toBe(11000 * KC);
    expect(g.months.filter((m: { whole: boolean }) => m.whole)).toHaveLength(6);
  });

  it('oprava auta je mimořádná a do běžných výdajů nevstupuje, uživatel to může změnit', async () => {
    const g = await guru(user);
    const month = g.months.find((m: { month: string }) => m.month === inMonth(2, 1));
    expect(month).toMatchObject({ expense: 19060 * KC, exceptional: 15000 * KC, common: 4060 * KC, once: 50000 * KC });
    expect(g.money.month_expense).toBe(4060 * KC);
    const { id } = await one(user, `select id from transactions where title = 'Oprava auta'`);
    await as(db, user, 'insert into guru_marks (transaction_id, exceptional) values ($1, false)', [id]);
    const changed = (await guru(user)).months.find((m: { month: string }) => m.month === inMonth(2, 1));
    expect(changed).toMatchObject({ exceptional: 0, common: 19060 * KC });
    await as(db, user, 'delete from guru_marks');
    await expect(as(db, jan, 'insert into guru_marks (transaction_id, exceptional) values ($1, true)', [id])).rejects.toThrow();
  });

  it('součty kategorií a drobné nákupy', async () => {
    const g = await guru(user);
    expect(g.categories.find((c: { id: string }) => c.id === cat.groceries)).toMatchObject({ now: 0, month_common: 4000 * KC, usual: 4000 * KC });
    expect(g.small).toMatchObject({ months: 3, records: 1, amount: 60 * KC });
  });

  it('srovnání období rozloží rozdíl na části', async () => {
    const { r } = await one(user, 'select guru_compare($1, $2, $3, $4) r', [inMonth(1, 1), inMonth(1, 28), inMonth(2, 1), inMonth(2, 28)]);
    expect(r).toMatchObject({ enough: true, now: { income: 35000 * KC, common: 4060 * KC, exceptional: 0 }, before: { once: 50000 * KC, common: 4060 * KC, exceptional: 15000 * KC, days: 28 } });
  });

  it('domácnost má vlastní rozbor bez osobních záznamů', async () => {
    const g = await guru(jan, 'household');
    expect(g.money).toBeUndefined();
    expect(g.months).toEqual([]);
    expect(g.pace.spent).toBe(0);
  });
});

describe('osobní plán', () => {
  it('sleduje průběh, vyhodnotí se až po konci a ručně ho splnit nejde', async () => {
    const insert = (extra: string, values: unknown[]) => one(petr, `insert into guru_tasks (tip, kind, title, target, category_id, from_on, to_on) values (${extra}) returning id`, values);
    const limit = (await insert(`'category:g', 'limit', 'Potraviny do 1 000', $1, $2, $3, $4`, [1000 * KC, cat.groceries, ago(20), ago(-5)])).id;
    const value = async (id: string) => (await one(petr, 'select guru_plan() r')).r.find((t: { id: string }) => t.id === id);
    expect((await value(limit)).value).toBe(4500 * KC);
    expect(await as(db, jan, 'select * from guru_tasks')).toHaveLength(0);
    await expect(as(db, petr, `update guru_tasks set status = 'done' where id = $1`, [limit])).rejects.toThrow();
    // Stejný návrh jde přijmout jen jednou.
    await expect(insert(`'category:g', 'limit', 'Znovu', 1, $1, $2, $3`, [cat.groceries, ago(0), ago(-5)])).rejects.toThrow();

    await db.query(`update guru_tasks set to_on = private.today() - 1 where id = $1`, [limit]);
    const save = (await insert(`'reserve', 'save', 'Odložit', $1, null, $2, $3`, [1500 * KC, ago(10), ago(1)])).id;
    await as(db, petr, 'select ensure_reminders()');
    expect(await value(limit)).toMatchObject({ status: 'missed', result: 3000 * KC });
    expect(await value(save)).toMatchObject({ status: 'missed', result: 0 });
    const titles = (await notes(petr)).map((n) => n.title);
    expect(titles).toContain('Plán nevyšel: Potraviny do 1 000');
  });
  it('převod na spořicí účet se počítá jako odložené peníze', async () => {
    const accounts = await as(db, petr, 'select id, kind from accounts');
    const id = (k: string) => accounts.find((a) => a.kind === k)!.id;
    await as(db, petr, `insert into guru_tasks (tip, kind, title, target, from_on, to_on) values ('reserve', 'save', 'Rezerva', 100, $1, $2)`, [ago(1), ago(-20)]);
    const before = (await guru(petr)).money;
    await add(petr, { type: 'transfer', title: 'Spoření', amount: 300 * KC, occurred_on: ago(0), account_id: id('bank'), to_account_id: id('savings') });
    const plan = (await one(petr, 'select guru_plan() r')).r;
    // Včetně 2 000 Kč vložených na cíl.
    expect(plan.find((t: { title: string }) => t.title === 'Rezerva').value).toBe(2300 * KC);
    const after = (await guru(petr)).money;
    expect(before.balance - after.balance).toBe(300 * KC);
    expect(after.expected).toBe(before.expected);
  });
});

describe('upozornění guru', () => {
  it('přijdou jednou a po vypnutí vůbec', async () => {
    await as(db, eva, 'select ensure_reminders()');
    const first = await notes(eva);
    await as(db, eva, 'select ensure_reminders()');
    expect(await notes(eva)).toHaveLength(first.length);
    await as(db, jan, 'update guru_settings set enabled = false');
    await as(db, jan, `insert into accounts (name, opening_balance) values ('Účet', 100)`);
    await as(db, jan, 'select ensure_reminders()');
    expect(await notes(jan)).toHaveLength(0);
  });
  it('varuje, když peníze na blížící se platby nestačí', async () => {
    await as(db, jan, 'update guru_settings set enabled = true');
    await as(db, jan, 'select ensure_reminders()');
    const [n] = await notes(jan);
    // Podíl na nájmu 6 000 Kč, na účtu 1 Kč.
    expect(n).toMatchObject({ title: 'Peníze nemusí stačit', link: '/guru' });
    expect(n!.body).toContain('5 999');
  });
  it('plánovač na serveru projde všechny členy', async () => {
    await db.query('select private.make_all_reminders()');
  });
});
