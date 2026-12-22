import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

let db: pg.Client;
let petr: string, jan: string, tomas: string, cizi: string;
let rent: string, groceries: string;

const KC = 100;
const today = (shift = 0) => {
  const d = new Date(Date.now() + shift * 864e5);
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
};
const one = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
const sharesOf = (...pairs: [string, number][]) => JSON.stringify(pairs.map(([user_id, amount]) => ({ user_id, amount })));

/** Společný výdaj: v tisících haléřů nechceme přemýšlet, částky jsou v Kč. */
async function bill(user: string, title: string, amount: number, shares: [string, number][], o: Record<string, unknown> = {}): Promise<string> {
  const p: Record<string, unknown> = { due: null, paid: null, category: null, visibility: 'shared', allowed: [], account: null, id: null, ...o };
  if (!p.due && !p.paid && !p.id) p.due = today(5);
  const row = await one(
    user,
    `select save_shared_expense($1, $2, $3, $4, $5, $6, '', '', $7, $8, $9, 'expense', $10) id`,
    [title, amount * KC, sharesOf(...shares.map(([u, a]) => [u, a * KC] as [string, number])), p.due, p.paid, p.category, p.visibility, p.allowed, p.account, p.id],
  );
  return row.id as string;
}
const contribute = (user: string, id: string, amount: number, member: string | null = null, account: string | null = null) =>
  one(user, 'select add_contribution($1, $2, $3, $4, $5) id', [id, amount * KC, today(), member, account]).then((r) => r.id as string);
const shareStatus = async (user: string, id: string) =>
  Object.fromEntries((await as(db, user, 'select user_id, paid, status from share_status where transaction_id = $1', [id])).map((r) => [r.user_id, `${r.status} ${Number(r.paid) / KC}`]));
const personal = (user: string, fields: Record<string, unknown>) => {
  const all: Record<string, unknown> = { type: 'expense', title: 'x', amount: 100 * KC, occurred_on: today(), ...fields };
  const keys = Object.keys(all);
  return one(user, `insert into transactions (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(all)).then((r) => r.id as string);
};
const sees = async (user: string, id: string) => (await as(db, user, 'select 1 from transactions where id = $1', [id])).length === 1;
const balance = async (user: string, account: string) =>
  Number((await as(db, user, 'select balance from account_balances() where account_id = $1', [account]))[0]?.balance) / KC;
const account = (user: string, name: string, opening = 0) =>
  one(user, 'insert into accounts (name, opening_balance) values ($1, $2) returning id', [name, opening * KC]).then((r) => r.id as string);

beforeAll(async () => {
  db = await freshDb('finance');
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
  const { rows } = await db.query(`select key, id from categories where key in ('rent', 'groceries')`);
  rent = rows.find((r) => r.key === 'rent').id;
  groceries = rows.find((r) => r.key === 'groceries').id;
});
afterAll(() => db?.end());

describe('kdo co vidí a smí', () => {
  it('nepřihlášený nemá přístup k ničemu', async () => {
    for (const t of ['transactions', 'transaction_shares', 'accounts', 'recurring_payments', 'recurring_votes', 'categories', 'home_tiles', 'share_status', 'debt_status'])
      await expect(as(db, null, `select * from ${t}`), t).rejects.toThrow(/permission denied/);
    for (const f of ['ensure_planned()', 'settlement()', 'account_balances()', 'tile_summary(current_date)', 'share_summary(current_date)'])
      await expect(as(db, null, `select * from ${f}`), f).rejects.toThrow(/permission denied/);
  });

  it('osobní záznam: soukromý, vybraný, společný; správce nemá výjimku', async () => {
    const id = await personal(jan, { title: 'Dárek' });
    expect([await sees(jan, id), await sees(petr, id), await sees(tomas, id)]).toEqual([true, false, false]);
    await as(db, jan, `update transactions set visibility = 'selected', allowed_user_ids = $2 where id = $1`, [id, [tomas]]);
    expect([await sees(petr, id), await sees(tomas, id)]).toEqual([false, true]);
    await as(db, jan, `update transactions set visibility = 'shared', allowed_user_ids = '{}' where id = $1`, [id]);
    expect([await sees(petr, id), await sees(tomas, id), await sees(cizi, id)]).toEqual([true, true, false]);
  });

  it('cizí osobní záznam nejde upravit ani stornovat, vlastní nejde smazat', async () => {
    const id = await personal(jan, { visibility: 'shared' });
    await as(db, petr, 'update transactions set amount = 1 where id = $1', [id]);
    await expect(as(db, petr, 'select cancel_transaction($1)', [id])).rejects.toThrow(/jen vlastník/);
    expect((await one(jan, 'select amount from transactions where id = $1', [id])).amount).toBe('10000');
    await expect(as(db, jan, 'delete from transactions where id = $1', [id])).rejects.toThrow(/permission denied/);
  });

  it('společný záznam, příspěvek ani vlastníka nejde podvrhnout přímým zápisem', async () => {
    await expect(personal(jan, { type: 'contribution' })).rejects.toThrow(/Příspěvek musí patřit|row-level/);
    for (const col of ['household_id', 'owner_id', 'created_by', 'paid_by', 'recurring_id'])
      await expect(as(db, jan, `insert into transactions (type, title, amount, occurred_on, ${col}) values ('expense', 'x', 1, $1, $2)`, [today(), petr]), col).rejects.toThrow(/permission denied/);
    await expect(as(db, jan, 'insert into transaction_shares values ($1, $2, 5)', [petr, jan])).rejects.toThrow(/permission denied/);
    await expect(as(db, jan, `update recurring_payments set status = 'active'`)).rejects.toThrow(/permission denied/);
  });

  it('vybrat jde jen člena domácnosti a použít jen vlastní účet a kategorii', async () => {
    await expect(personal(jan, { visibility: 'selected', allowed_user_ids: [cizi] })).rejects.toThrow(/jen ostatní členy/);
    await expect(personal(jan, { account_id: await account(petr, 'Petrův') })).rejects.toThrow(/svůj účet/);
    const { id } = await one(petr, `insert into categories (owner_id, name, kind) values ($1, 'Moje', 'expense') returning id`, [petr]);
    await expect(personal(jan, { category_id: id })).rejects.toThrow(/kategorii/);
    await expect(bill(petr, 'x', 100, [[petr, 100]], { category: id })).rejects.toThrow(/kategorii/);
    expect(await personal(petr, { category_id: id })).toBeTruthy();
    expect(await as(db, jan, 'select 1 from categories where id = $1', [id])).toEqual([]);
  });

  it('společné kategorie a dlaždice mění jen správce', async () => {
    const add = (u: string) => as(db, u, `insert into categories (household_id, name, kind) select household_id, 'Zahrada', 'expense' from household_members where user_id = $1 returning id`, [u]);
    await expect(add(jan)).rejects.toThrow(/row-level security/);
    expect(await add(petr)).toHaveLength(1);
    await as(db, jan, `update home_tiles set name = 'hack'`);
    await as(db, petr, `update categories set name = 'hack' where key = 'rent'`);
    expect((await db.query(`select 1 from home_tiles where name = 'hack' union all select 1 from categories where name = 'hack'`)).rows).toEqual([]);
    expect(await as(db, cizi, `select 1 from categories where name = 'Zahrada'`)).toEqual([]);
  });

  it('společný výdaj jen pro vybrané nevidí ostatní, ani jeho podíly, příspěvky a historii', async () => {
    const id = await bill(petr, 'Překvapení', 600, [[petr, 300], [tomas, 300]], { visibility: 'selected' });
    const c = await contribute(tomas, id, 100);
    expect([await sees(petr, id), await sees(tomas, id), await sees(jan, id)]).toEqual([true, true, false]);
    expect([await sees(petr, c), await sees(tomas, c), await sees(jan, c)]).toEqual([true, true, false]);
    expect(await as(db, jan, 'select 1 from transaction_shares where transaction_id = $1', [id])).toEqual([]);
    await expect(contribute(jan, id, 10)).rejects.toThrow(/nebyl nalezen/);
    await expect(as(db, jan, 'select pay_shared_expense($1, $2)', [id, today()])).rejects.toThrow(/nebyl nalezen/);
    expect(await as(db, jan, `select 1 from audit_log where summary like '%Překvapení%'`)).toEqual([]);
  });

  it('cizí domácnost se ke společnému výdaji nedostane', async () => {
    const id = await bill(petr, 'Voda', 300, [[petr, 100], [jan, 100], [tomas, 100]]);
    expect(await sees(cizi, id)).toBe(false);
    for (const sql of ['select cancel_transaction($1)', `select add_contribution($1, 100, current_date)`, 'select pay_shared_expense($1, current_date)', 'select unpay_shared_expense($1)'])
      await expect(as(db, cizi, sql, [id]), sql).rejects.toThrow(/nebyl nalezen/);
    await expect(bill(petr, 'x', 100, [[cizi, 100]])).rejects.toThrow(/jen člen domácnosti/);
  });
});

describe('rozdělení a příspěvky', () => {
  it('součet podílů musí přesně sedět', async () => {
    await expect(bill(petr, 'x', 100, [[petr, 50], [jan, 49]])).rejects.toThrow(/Součet podílů/);
    await expect(bill(petr, 'x', 100, [[petr, 150], [jan, -50]])).rejects.toThrow(/není platné/);
    await expect(bill(petr, 'x', 100, [[petr, 50], [petr, 50]])).rejects.toThrow(/není platné/);
  });

  it('částečný příspěvek, doplacení a přeplacení', async () => {
    const id = await bill(petr, 'Elektřina', 3000, [[petr, 1000], [jan, 1000], [tomas, 1000]]);
    await contribute(jan, id, 400);
    expect(await shareStatus(jan, id)).toEqual({ [petr]: 'unpaid 0', [jan]: 'partial 400', [tomas]: 'unpaid 0' });
    await expect(contribute(jan, id, 700)).rejects.toThrow(/Zbývá zaplatit už jen 600 Kč/);
    await contribute(jan, id, 600);
    await expect(contribute(jan, id, 1)).rejects.toThrow(/už je zaplacený/);
    // Příspěvek za jiného člena jde, v záznamu je vidět, kdo ho zapsal.
    const c = await contribute(petr, id, 1000, tomas);
    expect(await one(petr, 'select owner_id, created_by from transactions where id = $1', [c])).toEqual({ owner_id: tomas, created_by: petr });
    expect(await shareStatus(jan, id)).toEqual({ [petr]: 'unpaid 0', [jan]: 'paid 1000', [tomas]: 'paid 1000' });
  });

  it('nezaplacený podíl po splatnosti', async () => {
    const id = await bill(petr, 'Stará faktura', 200, [[jan, 200]], { due: today(-3) });
    expect(await shareStatus(jan, id)).toEqual({ [jan]: 'overdue 0' });
  });

  it('příspěvky členů nejsou zaplacení faktury a faktura se do výdajů počítá jen jednou', async () => {
    const id = await bill(petr, 'Internet', 900, [[petr, 300], [jan, 300], [tomas, 300]]);
    for (const u of [petr, jan, tomas]) await contribute(u, id, 300);
    expect((await one(petr, 'select status from transactions where id = $1', [id])).status).toBe('planned');
    await as(db, jan, 'select pay_shared_expense($1, $2)', [id, today()]);
    const sums = await as(db, petr, `select bucket, sum(amount)::int / 100 s from transactions where (id = $1 or parent_id = $1) and status = 'done' group by 1 order by 1`, [id]);
    expect(sums).toEqual([{ bucket: 'contribution', s: 900 }, { bucket: 'expense', s: 900 }]);
  });

  it('kdo zaplatí celou fakturu, má vyrovnaný svůj podíl, a drží se to i po změně částky a zrušení úhrady', async () => {
    const id = await bill(petr, 'Nákup', 900, [[petr, 300], [jan, 300], [tomas, 300]], { paid: today() });
    expect(await shareStatus(jan, id)).toEqual({ [petr]: 'paid 300', [jan]: 'unpaid 0', [tomas]: 'unpaid 0' });
    await bill(petr, 'Nákup', 1200, [[petr, 600], [jan, 300], [tomas, 300]], { id });
    expect((await shareStatus(jan, id))[petr]).toBe('paid 600');
    await as(db, petr, 'select unpay_shared_expense($1)', [id]);
    expect((await shareStatus(jan, id))[petr]).toBe('unpaid 0');
    expect((await one(petr, 'select status, paid_by from transactions where id = $1', [id]))).toEqual({ status: 'planned', paid_by: null });
  });

  it('kdo komu dluží se vzájemně započte', async () => {
    const d = await freshHousehold();
    await d.bill(d.a, 900, [[d.a, 300], [d.b, 600]]);
    await d.bill(d.b, 400, [[d.a, 400]]);
    expect(await as(db, d.a, 'select debtor, creditor, amount::int / 100 amount from settlement()')).toEqual([{ debtor: d.b, creditor: d.a, amount: 200 }]);
  });

  it('podíl nejde snížit pod to, co člen už přispěl', async () => {
    const id = await bill(petr, 'Plyn', 1000, [[petr, 500], [jan, 500]]);
    await contribute(jan, id, 400);
    await expect(bill(petr, 'Plyn', 1000, [[petr, 1000]], { id })).rejects.toThrow(/už přispěl částkou 400 Kč/);
    await bill(petr, 'Plyn', 900, [[petr, 500], [jan, 400]], { id });
    expect((await shareStatus(petr, id))[jan]).toBe('paid 400');
  });

  it('společný výdaj upraví jen autor, plátce nebo správce', async () => {
    const id = await bill(jan, 'Úklid', 300, [[jan, 150], [tomas, 150]]);
    await expect(bill(tomas, 'Úklid', 100, [[jan, 100]], { id })).rejects.toThrow(/jen autor, plátce nebo správce/);
    await expect(as(db, tomas, 'select cancel_transaction($1)', [id])).rejects.toThrow(/jen autor, plátce nebo správce/);
    await bill(petr, 'Úklid', 100, [[jan, 100]], { id });
  });

  it('haléřové rozdělení třetinou se nikde neztratí', async () => {
    const row = await one(petr, `select save_shared_expense('Pizza', 10000, $1, current_date) id`, [sharesOf([petr, 3334], [jan, 3333], [tomas, 3333])]);
    const { s } = await one(petr, 'select sum(amount)::int s from transaction_shares where transaction_id = $1', [row.id]);
    expect(s).toBe(10000);
  });
});

/** Oddělená domácnost dvou lidí, aby součty neovlivnily ostatní testy. */
let n = 0;
async function freshHousehold() {
  n += 1;
  const a = await signUp(db, `a${n}@h.cz`, 'A');
  const b = await signUp(db, `b${n}@h.cz`, 'B');
  await as(db, a, `select create_household('H')`);
  const { token } = await one(a, 'select create_invitation($1) token', [`b${n}@h.cz`]);
  await as(db, b, 'select accept_invitation($1)', [token]);
  return { a, b, bill: (u: string, amount: number, shares: [string, number][], o = {}) => bill(u, 'Účet', amount, shares, { paid: today(), ...o }) };
}

describe('výpočty', () => {
  it('převod, půjčka, splátka, pohledávka a závazek nejsou příjem ani výdaj', async () => {
    const { a } = await freshHousehold();
    const [bank, cash] = [await account(a, 'Banka', 1000), await account(a, 'Hotovost')];
    await personal(a, { type: 'transfer', amount: 300 * KC, account_id: bank, to_account_id: cash });
    const loan = await personal(a, { type: 'loan', amount: 500 * KC, account_id: bank });
    await personal(a, { type: 'installment', amount: 200 * KC, account_id: bank, parent_id: loan });
    const lent = await personal(a, { type: 'receivable', amount: 100 * KC, account_id: cash });
    await personal(a, { type: 'installment', amount: 40 * KC, account_id: cash, parent_id: lent });
    await personal(a, { type: 'liability', amount: 70 * KC, account_id: cash });
    expect(await as(db, a, `select distinct bucket from transactions where owner_id = $1`, [a])).toEqual([{ bucket: 'none' }]);
    expect(await balance(a, bank)).toBe(1000 - 300 + 500 - 200);
    expect(await balance(a, cash)).toBe(300 - 100 + 40);
    expect(await as(db, a, `select type, (amount - repaid)::int / 100 zbyva from debt_status order by type::text`)).toEqual([
      { type: 'liability', zbyva: 70 },
      { type: 'loan', zbyva: 300 },
      { type: 'receivable', zbyva: 60 },
    ]);
    await expect(personal(a, { type: 'installment', amount: 301 * KC, parent_id: loan })).rejects.toThrow(/Splátky jsou vyšší/);
    await expect(as(db, a, 'update transactions set amount = 100 where id = $1', [loan])).rejects.toThrow(/Splátky jsou vyšší/);
  });

  it('plán ani storno zůstatek nemění, zůstatek sedí i s příspěvky ostatních', async () => {
    const { a, b } = await freshHousehold();
    const bank = await account(a, 'Banka', 10000);
    const bBank = await account(b, 'B', 5000);
    await personal(a, { type: 'income', status: 'planned', occurred_on: null, due_on: today(9), amount: 999 * KC, account_id: bank });
    const wrong = await personal(a, { amount: 777 * KC, account_id: bank });
    await as(db, a, 'select cancel_transaction($1, $2)', [wrong, 'Omyl']);
    expect(await balance(a, bank)).toBe(10000);
    const id = await bill(a, 'Nájem', 3000, [[a, 1500], [b, 1500]], { paid: today(), account: bank });
    expect(await balance(a, bank)).toBe(7000);
    await contribute(b, id, 1500, null, bBank);
    expect([await balance(a, bank), await balance(b, bBank)]).toEqual([8500, 3500]);
    // Cizí účet je vidět, jen když ho vlastník sdílí, a zůstatek pak sedí i pro ostatní.
    expect(await balance(b, bank)).toBeNaN();
    await personal(a, { amount: 500 * KC, account_id: bank });
    await as(db, a, `update accounts set visibility = 'shared' where id = $1`, [bank]);
    expect(await balance(b, bank)).toBe(8000);
  });

  it('vratka snižuje výdaj, není to příjem a nemůže ho přesáhnout', async () => {
    const { a, b } = await freshHousehold();
    const id = await bill(a, 'Energie', 1000, [[a, 500], [b, 500]], { paid: today(), category: rent });
    await as(db, a, 'select refund_shared_expense($1, $2, $3)', [id, 300 * KC, today()]);
    await expect(as(db, a, 'select refund_shared_expense($1, $2, $3)', [id, 701 * KC, today()])).rejects.toThrow(/Vratka je vyšší/);
    const [tile] = await as(db, a, `select s.paid::int / 100 paid from tile_summary($1) s join home_tiles t on t.id = s.tile_id where t.name = 'Nájem'`, [today()]);
    expect(tile!.paid).toBe(700);
    await expect(as(db, a, 'select cancel_transaction($1)', [id])).rejects.toThrow(/Nejdřív stornujte/);
  });

  it('dlaždice: skutečně zaplaceno, čeká na zaplacení a zbytek v Jiné', async () => {
    const { a, b } = await freshHousehold();
    await bill(a, 'Nájem', 9000, [[a, 4500], [b, 4500]], { due: today(), category: rent });
    await bill(a, 'Albert', 500, [[a, 500]], { paid: today(), category: groceries });
    await bill(a, 'Zámek', 200, [[a, 200]], { paid: today() });
    const zrusit = await bill(a, 'Omyl', 5000, [[a, 5000]], { paid: today(), category: groceries });
    await as(db, a, 'select cancel_transaction($1)', [zrusit]);
    await personal(a, { visibility: 'shared', category_id: groceries, amount: 100000 });
    await as(db, a, `update home_tiles set monthly_plan = 600000 where name = 'Potraviny'`);
    const rows = await as(db, b, `select t.name, s.paid::int / 100 paid, s.waiting::int / 100 waiting, s.plan::int / 100 plan from tile_summary($1) s join home_tiles t on t.id = s.tile_id order by t.position`, [today()]);
    expect(rows).toEqual([
      { name: 'Nájem', paid: 0, waiting: 9000, plan: 9000 },
      { name: 'Operátor', paid: 0, waiting: 0, plan: 0 },
      { name: 'Potraviny', paid: 500, waiting: 0, plan: 6000 },
      { name: 'Tankování a doprava', paid: 0, waiting: 0, plan: 0 },
      { name: 'Jiné', paid: 200, waiting: 0, plan: 200 },
    ]);
    const shares = await as(db, a, 'select user_id, share::int / 100 share, paid::int / 100 paid from share_summary($1)', [today()]);
    expect(Object.fromEntries(shares.map((r) => [r.user_id, [r.share, r.paid]]))).toEqual({ [a]: [5200, 700], [b]: [4500, 0] });
  });

  it('budoucí datum nejde zapsat jako provedené', async () => {
    await expect(personal(jan, { occurred_on: today(2) })).rejects.toThrow(/nemůže být v budoucnosti/);
  });
});

describe('storno a historie', () => {
  it('storno záznam nesmaže, zapíše důvod a nejde vrátit ani upravit', async () => {
    const id = await personal(jan, { title: 'Kino', amount: 200 * KC });
    await as(db, jan, 'select cancel_transaction($1, $2)', [id, 'Zadáno omylem']);
    expect(await one(jan, 'select status, cancel_reason, amount from transactions where id = $1', [id])).toEqual({ status: 'cancelled', cancel_reason: 'Zadáno omylem', amount: '20000' });
    await expect(as(db, jan, `update transactions set status = 'done' where id = $1`, [id])).rejects.toThrow(/nejde obnovit/);
    await expect(as(db, jan, 'update transactions set amount = 5 where id = $1', [id])).rejects.toThrow(/nejde upravit/);
    const log = await as(db, jan, 'select operation, scope, summary from audit_log where entity_id = $1 order by id', [id]);
    expect(log).toEqual([
      { operation: 'create', scope: 'private', summary: 'Výdaj: Kino, 200 Kč' },
      { operation: 'cancel', scope: 'private', summary: 'Výdaj: Kino, 200 Kč' },
    ]);
    expect(await as(db, petr, 'select 1 from audit_log where entity_id = $1', [id])).toEqual([]);
  });

  it('storno společného výdaje stornuje i příspěvky', async () => {
    const id = await bill(petr, 'Pračka', 1000, [[petr, 500], [jan, 500]]);
    const c = await contribute(jan, id, 500);
    await as(db, petr, 'select cancel_transaction($1)', [id]);
    expect((await one(jan, 'select status from transactions where id = $1', [c])).status).toBe('cancelled');
    await expect(contribute(jan, id, 5)).rejects.toThrow(/stornovaný/);
  });

  it('změna částky má v historii původní i novou hodnotu', async () => {
    const id = await bill(petr, 'Koberec', 1000, [[petr, 1000]]);
    await bill(petr, 'Koberec', 1250, [[petr, 1250]], { id });
    const row = await one(jan, `select before ->> 'amount' b, after ->> 'amount' a from audit_log where entity_id = $1 and entity_type = 'transactions' and operation = 'update'`, [id]);
    expect(row).toEqual({ b: '100000', a: '125000' });
  });
});

describe('pravidelné platby', () => {
  const propose = (u: string, title: string, amount: number, shares: [string, number][], id: string | null = null) =>
    one(u, `select propose_recurring($1, $2, $3, $4, p_id => $5) id`, [title, amount * KC, sharesOf(...shares.map(([x, v]) => [x, v * KC] as [string, number])), today(3), id]).then((r) => r.id as string);
  const vote = (u: string, id: string, decision: string, note = '') => as(db, u, 'select vote_recurring($1, $2, $3)', [id, decision, note]);
  const status = async (id: string) => (await db.query('select status, amount::int / 100 amount, proposal is not null waiting from recurring_payments where id = $1', [id])).rows[0];
  const planned = async (id: string) => (await db.query(`select amount::int / 100 a from transactions where recurring_id = $1 and status = 'planned' order by due_on`, [id])).rows.map((r) => r.a);

  it('osobní platba připraví budoucí termíny a opakované volání je nezdvojí', async () => {
    const { id } = await one(jan, `insert into recurring_payments (title, amount, unit, every, start_on) values ('Spotify', 16900, 'week', 2, $1) returning id`, [today(1)]);
    expect(await planned(id)).toEqual([169, 169, 169, 169]);
    await as(db, jan, 'select ensure_planned()');
    await as(db, petr, 'select ensure_planned()');
    expect(await planned(id)).toHaveLength(4);
    await as(db, jan, 'update recurring_payments set amount = 19900 where id = $1', [id]);
    expect(await planned(id)).toEqual([199, 199, 199, 199]);
    expect(await as(db, petr, 'select 1 from recurring_payments where id = $1', [id])).toEqual([]);
    await as(db, jan, `select set_recurring_status($1, 'paused')`, [id]);
    expect(await planned(id)).toEqual([]);
    await as(db, jan, `select set_recurring_status($1, 'active')`, [id]);
    expect(await planned(id)).toHaveLength(4);
  });

  it('platba k 31. dni po únoru zůstane na konci měsíce', async () => {
    const { rows } = await db.query(`select to_char(d, 'DD.MM.') d from private.occurrences('2027-01-31', null, 'month', 1, '2027-01-01', '2027-04-30') d`);
    expect(rows.map((r) => r.d)).toEqual(['31.01.', '28.02.', '31.03.', '30.04.']);
  });

  it('společná platba je závazek až po schválení všemi, kterých se týká', async () => {
    const id = await propose(petr, 'Nájem', 15000, [[petr, 5000], [jan, 5000], [tomas, 5000]]);
    expect(await status(id)).toMatchObject({ status: 'proposed' });
    expect(await planned(id)).toEqual([]);
    await vote(jan, id, 'approved');
    expect(await status(id)).toMatchObject({ status: 'proposed' });
    await vote(tomas, id, 'approved');
    expect(await status(id)).toMatchObject({ status: 'active' });
    expect((await planned(id))[0]).toBe(15000);
    const { rows } = await db.query('select count(*)::int c from transaction_shares s join transactions t on t.id = s.transaction_id where t.recurring_id = $1', [id]);
    expect(rows[0].c).toBeGreaterThanOrEqual(3);
  });

  it('odmítnutí, návrh změny a nové kolo', async () => {
    const id = await propose(petr, 'Netflix', 300, [[petr, 150], [jan, 150]]);
    await expect(vote(tomas, id, 'approved')).rejects.toThrow(/kterých se týká/);
    await expect(vote(cizi, id, 'approved')).rejects.toThrow(/nebyla nalezena/);
    await expect(vote(jan, id, 'change')).rejects.toThrow(/Napište/);
    await vote(jan, id, 'change', 'Stačí levnější tarif');
    expect(await status(id)).toMatchObject({ status: 'proposed' });
    await propose(petr, 'Netflix', 200, [[petr, 100], [jan, 100]], id);
    await vote(jan, id, 'rejected');
    expect(await status(id)).toMatchObject({ status: 'rejected' });
    await propose(petr, 'Netflix', 200, [[petr, 100], [jan, 100]], id);
    await vote(jan, id, 'approved');
    expect(await status(id)).toMatchObject({ status: 'active', amount: 200 });
  });

  it('změna schválené platby platí až po schválení a nemění už rozplacené měsíce', async () => {
    const id = await propose(petr, 'Garáž', 1000, [[petr, 500], [jan, 500]]);
    await vote(jan, id, 'approved');
    const { rows } = await db.query(`select id from transactions where recurring_id = $1 order by due_on`, [id]);
    await contribute(jan, rows[0].id, 500);
    await propose(jan, 'Garáž', 1400, [[petr, 700], [jan, 700]], id);
    expect(await status(id)).toEqual({ status: 'active', amount: 1000, waiting: true });
    await vote(petr, id, 'approved');
    expect(await status(id)).toEqual({ status: 'active', amount: 1400, waiting: false });
    expect(await planned(id)).toEqual([1000, 1400].slice(0, rows.length));
    // Odmítnutá změna nechá platit původní podmínky.
    await propose(jan, 'Garáž', 9000, [[petr, 8000], [jan, 1000]], id);
    await vote(petr, id, 'rejected');
    expect(await status(id)).toEqual({ status: 'active', amount: 1400, waiting: false });
  });
});

describe('odchod člena a zrušení účtu', () => {
  it('odchozí člen ztratí přístup, platby s jeho podílem počkají, společné záznamy zůstanou', async () => {
    const { a, b } = await freshHousehold();
    const id = await bill(a, 'Pohovka', 800, [[a, 400], [b, 400]]);
    const c = await contribute(b, id, 400);
    const own = await personal(b, { title: 'Moje' });
    const shown = await personal(a, { visibility: 'selected', allowed_user_ids: [b] });
    const rec = (await one(a, `select propose_recurring('Voda', 1000, $1, $2) id`, [sharesOf([a, 500], [b, 500]), today(2)])).id;
    await as(db, b, `select vote_recurring($1, 'approved')`, [rec]);
    await as(db, a, 'delete from household_members where user_id = $1', [b]);
    expect([await sees(b, id), await sees(b, c), await sees(b, own), await sees(b, shown)]).toEqual([false, true, true, false]);
    expect(await one(a, 'select visibility, allowed_user_ids from transactions where id = $1', [shown])).toEqual({ visibility: 'private', allowed_user_ids: [] });
    expect((await one(a, 'select status from recurring_payments where id = $1', [rec])).status).toBe('paused');
    await expect(as(db, a, `select set_recurring_status($1, 'active')`, [rec])).rejects.toThrow(/nové rozdělení/);
    await db.query('delete from auth.users where id = $1', [b]);
    expect(await sees(a, c)).toBe(true);
    expect(await shareStatus(a, id)).toMatchObject({ [a]: 'unpaid 0' });
    expect((await db.query('select 1 from transactions where id = $1', [own])).rows).toEqual([]);
  });
});
