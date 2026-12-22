import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

/**
 * Nezávislý přepočet. Tři členové náhodně zapisují, platí, přispívají, vracejí a stornují. Vedle toho si test
 * vede vlastní jednoduchý sešit a na konci porovná každé číslo, které aplikace ukazuje, na haléř přesně.
 */

type Kind = 'income' | 'expense' | 'refund' | 'debt' | 'contribution' | 'transfer';
interface Line {
  id: string;
  kind: Kind;
  who: string; // komu záznam patří; u společné faktury, kdo ji zapsal
  shared: boolean;
  status: 'planned' | 'done' | 'cancelled';
  amount: number;
  sign: number; // pohyb na účtu
  day: string | null; // kdy peníze pohnuly
  due: string | null;
  category: string | null;
  account?: string | null;
  to?: string | null;
  parent?: string;
  payer?: string | null;
  shares?: Map<string, number>;
  cover?: boolean; // vlastní podíl toho, kdo zaplatil celou fakturu
}

let db: pg.Client;
let people: string[];
let today: string;
let seed = 20261222;
/** Opakovatelná náhoda, aby se případná chyba dala zopakovat. */
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const int = (from: number, to: number) => from + Math.floor(rnd() * (to - from + 1));
const pick = <T>(list: T[]) => list[int(0, list.length - 1)]!;
const back = (days: number) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);

const lines: Line[] = [];
const accounts: { id: string; owner: string; opening: number }[] = [];
let categories: string[];
const refused: string[] = [];

const one = async (user: string, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
const live = (l: Line) => l.status !== 'cancelled';
const children = (l: Line) => lines.filter((x) => x.parent === l.id && live(x));
const paidBy = (bill: Line, who: string, withCover = true) =>
  children(bill).filter((c) => c.kind === 'contribution' && c.who === who && (withCover || !c.cover)).reduce((a, c) => a + c.amount, 0);
const total = (list: Line[]) => list.reduce((a, l) => a + l.amount, 0);
const period = (l: Line) => (l.due ?? l.day)!;

/** Kdo zaplatí celou fakturu, tím vyrovná zbytek vlastního podílu. */
async function cover(bill: Line) {
  const old = children(bill).find((c) => c.cover);
  if (old) old.status = 'cancelled';
  if (bill.status !== 'done' || !bill.payer) return;
  const left = (bill.shares!.get(bill.payer) ?? 0) - paidBy(bill, bill.payer, false);
  if (left > 0) lines.push({ id: `cover-${bill.id}`, kind: 'contribution', who: bill.payer, shared: true, status: 'done', amount: left, sign: -1, day: bill.day, due: null, category: bill.category, parent: bill.id, cover: true });
}

/** Rozdělí částku náhodně, ale přesně. */
function split(amount: number): Map<string, number> {
  const who = people.filter(() => rnd() < 0.8);
  if (!who.length) who.push(pick(people));
  const out = new Map<string, number>();
  let left = amount;
  who.forEach((p, i) => {
    const part = i === who.length - 1 ? left : Math.min(left - (who.length - 1 - i), Math.max(1, Math.floor((amount / who.length) * (0.5 + rnd()))));
    out.set(p, part);
    left -= part;
  });
  return out;
}
const sharesJson = (m: Map<string, number>) => JSON.stringify([...m].map(([user_id, amount]) => ({ user_id, amount })));

/** Provede krok v databázi a jen když projde, zapíše ho do sešitu. */
async function step(who: string) {
  const mine = accounts.filter((a) => a.owner === who);
  const account = rnd() < 0.8 ? pick(mine).id : null;
  const amount = int(100, 500_000);
  const day = back(int(0, 100));
  const category = rnd() < 0.8 ? pick(categories) : null;
  const action = rnd();
  const add = async (type: string, l: Partial<Line>, extra: Record<string, unknown> = {}) => {
    const planned = l.status === 'planned';
    const row: Record<string, unknown> = { type, title: type, amount: l.amount ?? amount, status: planned ? 'planned' : 'done', occurred_on: planned ? null : day, due_on: l.due ?? null, account_id: account, category_id: l.category ?? null, ...extra };
    const keys = Object.keys(row);
    const { id } = await one(who, `insert into transactions (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(row));
    lines.push({ id, kind: 'expense', who, shared: false, status: 'done', amount, sign: -1, day: planned ? null : day, due: null, category: null, account, ...l });
  };
  if (action < 0.12) return add(pick(['income', 'sale']), { kind: 'income', sign: 1, category: null });
  if (action < 0.3) return add(pick(['expense', 'payment', 'purchase']), { category, due: rnd() < 0.2 ? back(int(-20, 60)) : null });
  if (action < 0.36) return add('expense', { category, status: 'planned', due: back(int(-30, 60)) });
  if (action < 0.4) {
    const up = rnd() < 0.5;
    return add('other', { kind: up ? 'income' : 'expense', sign: up ? 1 : -1 }, { direction: up ? 1 : -1 });
  }
  if (action < 0.45) return add('transfer', { kind: 'transfer', account: mine[0]!.id, to: mine[1]!.id }, { account_id: mine[0]!.id, to_account_id: mine[1]!.id });
  if (action < 0.5) {
    const type = pick(['loan', 'receivable', 'liability']);
    return add(type, { kind: 'debt', sign: { loan: 1, receivable: -1, liability: 0 }[type]! });
  }
  if (action < 0.55) {
    const debt = pick(lines.filter((l) => l.kind === 'debt' && l.who === who && !l.parent && live(l)));
    if (!debt) return;
    const type = (await one(who, 'select type from transactions where id = $1', [debt.id])).type;
    return add('installment', { kind: 'debt', sign: type === 'receivable' ? 1 : -1, parent: debt.id, amount: int(100, 100_000) }, { parent_id: debt.id });
  }
  if (action < 0.6) {
    const bought = pick(lines.filter((l) => l.kind === 'expense' && !l.shared && l.who === who && l.status === 'done'));
    if (!bought) return;
    return add('refund', { kind: 'refund', sign: 1, parent: bought.id, category: bought.category, amount: int(100, bought.amount) }, { parent_id: bought.id });
  }
  if (action < 0.76) {
    const shares = split(amount);
    const paid = rnd() < 0.5;
    const due = paid && rnd() < 0.5 ? null : back(int(-20, 90));
    const { id } = await one(who, 'select save_shared_expense(p_title => $1, p_amount => $2, p_shares => $3, p_due_on => $4, p_paid_on => $5, p_category => $6, p_account => $7) id', ['faktura', amount, sharesJson(shares), due, paid ? day : null, category, paid ? account : null]);
    const bill: Line = { id, kind: 'expense', who, shared: true, status: paid ? 'done' : 'planned', amount, sign: -1, day: paid ? day : null, due, category, account: paid ? account : null, payer: paid ? who : null, shares };
    lines.push(bill);
    return cover(bill);
  }
  const bill = pick(lines.filter((l) => l.kind === 'expense' && l.shared && live(l)));
  if (action < 0.92 && bill) {
    if (bill.status === 'planned' && rnd() < 0.4) {
      await as(db, who, 'select pay_shared_expense($1, $2, $3)', [bill.id, day, account]);
      Object.assign(bill, { status: 'done', day, payer: who, account });
      return cover(bill);
    }
    if (bill.status === 'done' && rnd() < 0.2) {
      const value = int(100, bill.amount);
      const { id } = await one(who, 'select refund_shared_expense($1, $2, $3) id', [bill.id, value, day]);
      lines.push({ id, kind: 'refund', who, shared: true, status: 'done', amount: value, sign: 1, day, due: null, category: bill.category, account: null, parent: bill.id });
      return;
    }
    if (bill.status === 'done' && rnd() < 0.15) {
      await as(db, who, 'select unpay_shared_expense($1)', [bill.id]);
      Object.assign(bill, { status: 'planned', due: bill.due ?? bill.day, day: null, payer: null, account: null });
      return cover(bill);
    }
    const left = (bill.shares!.get(who) ?? 0) - paidBy(bill, who);
    const value = rnd() < 0.5 ? left : int(1, Math.max(1, left));
    const { id } = await one(who, 'select add_contribution($1, $2, $3, null, $4) id', [bill.id, value, day, account]);
    lines.push({ id, kind: 'contribution', who, shared: true, status: 'done', amount: value, sign: -1, day, due: null, category: bill.category, account, parent: bill.id });
    return;
  }
  const doomed = pick(lines.filter((l) => live(l) && !l.cover && (l.shared ? l.kind !== 'contribution' || l.who === who : l.who === who)));
  if (!doomed) return;
  await as(db, who, `select cancel_transaction($1, 'omyl')`, [doomed.id]);
  for (const l of lines) if (l === doomed || l.parent === doomed.id) l.status = 'cancelled';
  const parent = lines.find((l) => l.id === doomed.parent);
  if (doomed.kind === 'contribution' && parent) await cover(parent);
}

beforeAll(async () => {
  db = await freshDb('vypocty');
  people = [];
  for (const [mail, name] of [['petr', 'Petr'], ['jan', 'Jan'], ['tomas', 'Tomáš']] as const) people.push(await signUp(db, `${mail}@test.cz`, name));
  await as(db, people[0]!, `select create_household('Novákovi')`);
  for (const [i, mail] of [[1, 'jan'], [2, 'tomas']] as const) {
    const { token } = await one(people[0]!, `select create_invitation($1, 'admin') token`, [`${mail}@test.cz`]);
    await as(db, people[i]!, 'select accept_invitation($1)', [token]);
  }
  today = (await db.query('select private.today()::text d')).rows[0].d;
  categories = (await db.query(`select id from categories where key is not null and kind = 'expense'`)).rows.map((r) => r.id);
  for (const owner of people)
    for (const name of ['Běžný', 'Spořicí']) {
      const opening = int(-50_000, 5_000_000);
      accounts.push({ id: (await one(owner, 'insert into accounts (name, opening_balance) values ($1, $2) returning id', [name, opening])).id, owner, opening });
    }
  for (let i = 0; i < 700; i++) {
    const before = lines.length;
    await step(pick(people)).catch((e: Error & { code?: string }) => {
      // Odmítnuté kroky jsou v pořádku (přeplacený podíl, vratka nad cenu…), do sešitu se nezapíší.
      if (e.code !== 'P0001' && e.code !== '42501') throw e;
      lines.length = before;
      refused.push(e.message);
    });
  }
}, 60_000);
afterAll(() => db?.end());

const ranges = () => [
  [back(100), today],
  [back(45), back(15)],
  [`${today.slice(0, 7)}-01`, today],
  [back(10), back(10)],
] as const;
const inside = (l: Line, [from, to]: readonly [string, string]) => period(l) >= from && period(l) <= to;
const done = (l: Line) => l.status === 'done';
/** Osobní pohled: vlastní záznamy a vlastní příspěvky. Domácnost: společné faktury a vratky. */
const seen = (scope: string, who: string) => (l: Line) => (scope === 'mine' ? l.who === who && (!l.shared || l.kind === 'contribution') : l.shared && l.kind !== 'contribution');
const sums = (list: Line[]) => {
  const spent = list.filter((l) => l.kind === 'expense' || l.kind === 'contribution');
  const returned = list.filter((l) => l.kind === 'refund');
  return { income: total(list.filter((l) => l.kind === 'income' && done(l))), expense: total(spent.filter(done)) - total(returned.filter(done)), refunds: total(returned.filter(done)), planned_expense: total(spent.filter((l) => l.status === 'planned')) };
};

describe('700 náhodných kroků proti nezávislému sešitu', () => {
  it('proběhlo od všeho něco', () => {
    expect(refused.length).toBeLessThan(250);
    expect(lines.length).toBeGreaterThan(400);
    for (const kind of ['income', 'expense', 'refund', 'debt', 'contribution', 'transfer'] as Kind[]) expect(lines.filter((l) => l.kind === kind && done(l)).length, kind).toBeGreaterThan(2);
    for (const l of [lines.filter((x) => x.kind === 'refund' && x.shared), lines.filter((x) => x.cover && done(x)), lines.filter((x) => !live(x)), lines.filter((x) => x.status === 'planned')]) expect(l.length).toBeGreaterThan(2);
  });

  it('zůstatky účtů', async () => {
    for (const who of people) {
      const rows = await as(db, who, 'select account_id, balance from account_balances()');
      for (const a of accounts.filter((x) => x.owner === who)) {
        const own = lines.filter((l) => done(l) && l.account === a.id).reduce((s, l) => s + l.sign * l.amount, 0);
        const incoming = total(lines.filter((l) => done(l) && l.to === a.id));
        // Kdo zaplatil fakturu ze svého účtu, tomu na něj přišly příspěvky ostatních.
        const helped = total(lines.filter((l) => done(l) && l.kind === 'contribution' && !l.cover && lines.some((b) => b.id === l.parent && done(b) && b.account === a.id)));
        expect(Number(rows.find((r) => r.account_id === a.id)!.balance)).toBe(a.opening + own + incoming + helped);
      }
      const { balance } = (await as(db, who, `select balance from balance_series($1, $1, 'day')`, [today]))[0]!;
      expect(Number(balance)).toBe(rows.filter((r) => accounts.some((a) => a.id === r.account_id && a.owner === who)).reduce((s, r) => s + Number(r.balance), 0));
    }
  });

  it('přehledy: souhrn, vývoj, kategorie i seznam záznamů dávají stejné a správné číslo', async () => {
    for (const who of people)
      for (const scope of ['mine', 'household'])
        for (const range of ranges()) {
          const list = lines.filter((l) => live(l) && inside(l, range)).filter(seen(scope, who));
          const want = sums(list);
          const { r } = await one(who, `select report($1, $2, $3, 'day', $2, $3) r`, [scope, ...range]);
          expect(r.totals, `${scope} ${range}`).toMatchObject(want);
          expect(r.before).toEqual(r.totals);
          const add = (key: string) => r.series.reduce((s: number, x: any) => s + x[key], 0);
          expect([add('income'), add('expense'), add('planned')]).toEqual([want.income, want.expense, want.planned_expense]);
          expect(r.categories.reduce((s: number, x: any) => s + x.amount, 0)).toBe(want.expense);
          for (const c of categories) {
            const only = sums(list.filter((l) => l.category === c));
            expect(r.categories.find((x: any) => x.id === c)?.amount ?? 0).toBe(only.expense);
          }
          const { p } = await one(who, `select report_records($1, $2, $3, p_status => 'done', p_limit => 500) p`, [scope, ...range]);
          expect([p.income, p.expense]).toEqual([want.income, want.expense]);
        }
  });

  it('podíly členů, nedoplatky a kdo komu dluží', async () => {
    const month = today.slice(0, 7);
    const bills = lines.filter((l) => l.shared && l.kind === 'expense' && live(l));
    const rows = await as(db, people[0]!, 'select * from share_summary($1)', [today]);
    for (const who of people) {
      const own = bills.filter((b) => b.shares!.has(who) && period(b).startsWith(month));
      const row = rows.find((r) => r.user_id === who) ?? { share: 0, paid: 0, overdue: 0 };
      expect(Number(row.share)).toBe(own.reduce((s, b) => s + b.shares!.get(who)!, 0));
      expect(Number(row.paid)).toBe(own.reduce((s, b) => s + paidBy(b, who), 0));
      expect(Number(row.overdue)).toBe(own.filter((b) => b.due && b.due < today).reduce((s, b) => s + b.shares!.get(who)! - paidBy(b, who), 0));
    }
    const owes = (a: string, b: string) => bills.filter((x) => done(x) && x.payer === b && x.shares!.has(a)).reduce((s, x) => s + x.shares!.get(a)! - paidBy(x, a), 0);
    const debts = await as(db, people[1]!, 'select * from settlement()');
    for (const a of people)
      for (const b of people)
        if (a !== b) expect(Number(debts.find((d) => d.debtor === a && d.creditor === b)?.amount ?? 0)).toBe(Math.max(0, owes(a, b) - owes(b, a)));
  });

  it('dlaždice na hlavní stránce rozdělí měsíc beze zbytku', async () => {
    for (const day of [today, back(35), back(65)]) {
      const month = lines.filter((l) => live(l) && l.shared && l.kind !== 'contribution' && period(l).startsWith(day.slice(0, 7)));
      const rows = await as(db, people[2]!, 'select * from tile_summary($1)', [day]);
      const want = sums(month);
      expect(rows.reduce((s, r) => s + Number(r.paid), 0)).toBe(want.expense);
      expect(rows.reduce((s, r) => s + Number(r.waiting), 0)).toBe(want.planned_expense);
    }
  });

  it('guru bere stejné příjmy a výdaje jako přehledy', async () => {
    for (const who of people)
      for (const scope of ['mine', 'household']) {
        const { r } = await one(who, 'select guru($1) r', [scope]);
        const months = r.months as { month: string; income: number; expense: number }[];
        expect(months.length).toBeGreaterThan(2);
        for (const m of months) {
          const want = sums(lines.filter((l) => done(l) && period(l).startsWith(m.month.slice(0, 7))).filter(seen(scope, who)));
          expect([m.month, m.income, m.expense]).toEqual([m.month, want.income, want.expense]);
        }
      }
  });

  it('každá změna nechala stopu v historii', async () => {
    const { n } = (await db.query(`select count(*)::int n from transactions t where not exists (select 1 from audit_log a where a.entity_id = t.id::text)`)).rows[0];
    expect(n).toBe(0);
  });
});

describe('příklady ze zadání', () => {
  it('nájem 22 500 Kč na tři: 7 500 / 7 500, 5 000 a 0, celkem zaplaceno 12 500', async () => {
    const [a, b, c] = people as [string, string, string];
    const KC = 100;
    const far = '2020-03-05';
    const { id } = await one(a, 'select save_shared_expense(p_title => $1, p_amount => $2, p_shares => $3, p_due_on => $4) id', ['Nájem', 22500 * KC, JSON.stringify(people.map((user_id) => ({ user_id, amount: 7500 * KC }))), far]);
    await as(db, a, 'select add_contribution($1, $2, $3)', [id, 7500 * KC, far]);
    await as(db, b, 'select add_contribution($1, $2, $3)', [id, 5000 * KC, far]);
    const rows = await as(db, c, 'select user_id, share::int, paid::int from share_summary($1)', [far]);
    expect(people.map((p) => rows.find((r) => r.user_id === p))).toEqual([
      { user_id: a, share: 7500 * KC, paid: 7500 * KC },
      { user_id: b, share: 7500 * KC, paid: 5000 * KC },
      { user_id: c, share: 7500 * KC, paid: 0 },
    ]);
    // Příspěvky nejsou úhrada faktury: domácnost zatím nic nezaplatila.
    const { r } = await one(c, `select report('household', $1, $1, 'day', $1, $1) r`, [far]);
    expect(r.totals).toMatchObject({ expense: 0, planned_expense: 22500 * KC });
  });
});
