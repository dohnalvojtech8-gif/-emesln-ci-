import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

/**
 * Kontrola celé aplikace najednou. Do všech tabulek zapíše záznamy s poznávacím slovem a pak se
 * každým účtem přečte úplně všechno, co přes API přečíst jde. Nová tabulka se zkouší sama.
 */

let db: pg.Client;
let petr: string, jan: string, tomas: string, eva: string, samotar: string;
const one = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
const sys = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

const SOUKROME = 'TajneJan'; // vidí jen Jan
const VYBRANE = 'ProPetra'; // vidí Jan a Petr
const SPOLECNE = 'ProVsechny'; // vidí celá domácnost
const DVOJICE = 'SeptandaJanTomas'; // zpráva mezi Janem a Tomášem
const id: Record<string, string> = {};

let day: string;
let tables: string[];
let functions: { name: string; signature: string }[];

/** Vše, co účet dokáže přečíst: tabulky, pohledy a funkce, které vracejí data. */
async function readAll(user: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const read = async (key: string, sql: string, params: unknown[] = []) => {
    try {
      out[key] = JSON.stringify(await as(db, user, sql, params));
    } catch (e) {
      out[key] = `chyba: ${(e as Error).message}`;
    }
  };
  for (const t of tables) {
    const columns = await sys(`select string_agg(quote_ident(column_name), ', ') c from information_schema.column_privileges where table_schema = 'public' and table_name = $1 and grantee = 'authenticated' and privilege_type = 'SELECT'`, [t]);
    if (columns[0].c) await read(t, `select ${columns[0].c} from public.${t}`);
  }
  const [from, to] = [`${Number(day.slice(0, 4)) - 1}-01-01`, `${Number(day.slice(0, 4)) + 1}-12-31`];
  await read('calendar_items', 'select * from calendar_items($1::date - 60, $1::date + 60)', [day]);
  for (const scope of ['mine', 'household']) {
    await read(`report ${scope}`, `select report($1, $2, $3, 'month', $2, $3)`, [scope, from, to]);
    await read(`report_records ${scope}`, 'select report_records($1, $2, $3, p_limit => 100)', [scope, from, to]);
    await read(`guru ${scope}`, 'select guru($1)', [scope]);
  }
  await read('guru_plan', 'select guru_plan()');
  await read('account_balances', 'select * from account_balances()');
  await read('tile_summary', 'select * from tile_summary($1)', [day]);
  await read('share_summary', 'select * from share_summary($1)', [day]);
  await read('settlement', 'select * from settlement()');
  for (const shared of [true, false]) await read(`shopping_suggestions ${shared}`, 'select * from shopping_suggestions($1)', [shared]);
  await read('member_report', `select member_report($1, $2, $3, 'month')`, [jan, from, to]);
  await read('visible_sections', 'select visible_sections($1)', [jan]);
  await read('chat_overview', 'select chat_overview()');
  for (const q of ['', SOUKROME, VYBRANE, SPOLECNE]) await read(`find_records ${q}`, 'select * from find_records($1)', [q]);
  await read('export_my_data', 'select export_my_data()');
  return out;
}
const where = (all: Record<string, string>, word: string) => Object.keys(all).filter((k) => all[k]!.includes(word));

/** Otisk obsahu celé databáze. Oznámení se vynechávají, ta zakládá server. */
async function snapshot(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const t of await sys(`select relname n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname <> 'notifications'`))
    out[t.n] = (await sys(`select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) h from public.${t.n} x`))[0].h;
  return out;
}

beforeAll(async () => {
  db = await freshDb('prava');
  petr = await signUp(db, 'petr@test.cz', 'Petr');
  jan = await signUp(db, 'jan@test.cz', 'Jan');
  tomas = await signUp(db, 'tomas@test.cz', 'Tomáš');
  eva = await signUp(db, 'eva@test.cz', 'Eva');
  samotar = await signUp(db, 'samotar@test.cz', 'Karel');
  await as(db, petr, `select create_household('Novákovi ${SPOLECNE}')`);
  await as(db, eva, `select create_household('Sousedi')`);
  for (const [user, email] of [[jan, 'jan@test.cz'], [tomas, 'tomas@test.cz']] as const) {
    const { token } = await one(petr, 'select create_invitation($1) token', [email]);
    await as(db, user, 'select accept_invitation($1)', [token]);
  }
  day = (await sys('select private.today()::text d'))[0].d;
  const home = (await one(petr, 'select id from households')).id as string;
  id.home = home;

  // Soukromé a vybrané záznamy patří Janovi, společné Petrovi (správci).
  for (const [key, word, user, vis, allowed] of [
    ['s', SOUKROME, jan, 'private', []],
    ['v', VYBRANE, jan, 'selected', [petr]],
    ['p', SPOLECNE, petr, 'shared', []],
  ] as const) {
    const add = async (what: string, sql: string, params: unknown[]) => {
      id[`${key}.${what}`] = (await one(user, `${sql} returning id`, params)).id;
    };
    await add('account', `insert into accounts (name, opening_balance, visibility, allowed_user_ids) values ($1, 100000, $2, $3)`, [`Účet ${word}`, vis, allowed]);
    await add('transaction', `insert into transactions (type, title, note, counterparty, amount, occurred_on, account_id, visibility, allowed_user_ids) values ('expense', $1, $1, $1, 12300, $2, $3, $4, $5)`, [`Výdaj ${word}`, day, id[`${key}.account`], vis, allowed]);
    await add('loan', `insert into transactions (type, title, counterparty, amount, occurred_on, visibility, allowed_user_ids) values ('receivable', $1, $1, 5000, $2, $3, $4)`, [`Dluh ${word}`, day, vis, allowed]);
    await add('recurring', `insert into recurring_payments (type, title, note, amount, start_on, visibility, allowed_user_ids) values ('expense', $1, $1, 9900, $2::date + 3, $3, $4)`, [`Platba ${word}`, day, vis, allowed]);
    await add('event', `insert into events (title, note, place, starts_on, ends_on, visibility, allowed_user_ids) values ($1, $1, $1, $2::date + 2, $2::date + 2, $3, $4)`, [`Událost ${word}`, day, vis, allowed]);
    const h = key === 'p' ? home : null;
    await add('goal', `insert into goals (title, note, target, household_id, visibility, allowed_user_ids) values ($1, $1, 100000, $2, $3, $4)`, [`Cíl ${word}`, h, vis, allowed]);
    await add('goal_entry', `insert into goal_entries (goal_id, amount, note) values ($1, 1000, $2)`, [id[`${key}.goal`], `Vklad ${word}`]);
    await add('item', `insert into items (title, note, place, price, household_id, visibility, allowed_user_ids) values ($1, $1, $1, 50000, $2, $3, $4)`, [`Věc ${word}`, h, vis, allowed]);
    await add('repair', `insert into repairs (title, note, place, material, planned_on, cost, household_id, visibility, allowed_user_ids) values ($1, $1, $1, $1, $2::date + 1, 7000, $3, $4, $5)`, [`Oprava ${word}`, day, h, vis, allowed]);
    await add('file', `insert into files (title, note, path, mime, size, kind, visibility, allowed_user_ids) values ($1, $1, $2, 'image/jpeg', 100, 'contract', $3, $4)`, [`Dokument ${word}`, `${user}/${key}-${word}.jpg`, vis, allowed]);
    await add('receipt', `insert into files (title, path, mime, size, kind, entity_type, entity_id) values ($1, $2, 'image/jpeg', 100, 'receipt', 'transaction', $3)`, [`Účtenka ${word}`, `${user}/u-${key}-${word}.jpg`, id[`${key}.transaction`]]);
  }
  id['s.category'] = (await one(jan, `insert into categories (name, kind, owner_id) values ($1, 'expense', $2) returning id`, [`Kat ${SOUKROME}`, jan])).id;
  await as(db, jan, `update transactions set category_id = $1 where id = $2`, [id['s.category'], id['s.transaction']]);
  id['s.purchase'] = (await one(jan, 'select open_list(false) id')).id;
  id['s.purchase_item'] = (await one(jan, `insert into purchase_items (purchase_id, name, price) values ($1, $2, 100) returning id`, [id['s.purchase'], `Zboží ${SOUKROME}`])).id;
  id['p.purchase'] = (await one(petr, 'select open_list(true) id')).id;
  id['p.purchase_item'] = (await one(petr, `insert into purchase_items (purchase_id, name, price) values ($1, $2, 100) returning id`, [id['p.purchase'], `Zboží ${SPOLECNE}`])).id;
  id['s.task'] = (await one(jan, `insert into guru_tasks (tip, kind, title, step, from_on, to_on) values ('rezerva', 'check', $1, $1, $2, $2::date + 30) returning id`, [`Úkol ${SOUKROME}`, day])).id;
  await as(db, jan, `insert into guru_marks (transaction_id, exceptional) values ($1, true)`, [id['s.transaction']]);
  await as(db, jan, `update profile_details set bio = $1`, [`O mně ${SOUKROME}`]);
  await as(db, jan, `update profile_sharing set visibility = 'private' where section = 'overview'`);
  await as(db, petr, `insert into product_prints (name, print) values ($1, $2)`, [`Produkt ${SPOLECNE}`, Array(128).fill(0.1)]);
  await as(db, jan, `select save_push('https://fcm.googleapis.com/fcm/send/${SOUKROME}', $1, $2, $3)`, ['B'.repeat(87), 'a'.repeat(22), `Telefon ${SOUKROME}`]);

  const three = JSON.stringify([petr, jan, tomas].map((user_id) => ({ user_id, amount: 100000 })));
  id['p.bill'] = (await one(petr, 'select save_shared_expense(p_title => $1, p_amount => 300000, p_shares => $2, p_due_on => $3) id', [`Faktura ${SPOLECNE}`, three, day])).id;
  id['p.contribution'] = (await one(petr, 'select add_contribution($1, 100000, $2) id', [id['p.bill'], day])).id;
  const two = JSON.stringify([jan, petr].map((user_id) => ({ user_id, amount: 50000 })));
  id['v.bill'] = (await one(jan, `select save_shared_expense(p_title => $1, p_amount => 100000, p_shares => $2, p_due_on => $3, p_visibility => 'selected', p_allowed => $4) id`, [`Faktura ${VYBRANE}`, two, day, [petr]])).id;
  id['p.shared_recurring'] = (await one(petr, 'select propose_recurring(p_title => $1, p_amount => 300000, p_shares => $2, p_start_on => $3) id', [`Nájem ${SPOLECNE}`, three, day])).id;
  id['p.invitation'] = (await one(petr, `select create_invitation('nekdo@test.cz') token`)).token && (await sys(`select id from invitations where email = 'nekdo@test.cz'`))[0].id;

  id['p.chat'] = (await one(petr, `select id from conversations where kind = 'shared'`)).id;
  id['p.message'] = (await one(petr, 'select send_message($1, $2) id', [id['p.chat'], `Zpráva ${SPOLECNE}`])).id;
  await as(db, petr, `insert into message_reactions (message_id, emoji) values ($1, '👍')`, [id['p.message']]);
  id['d.chat'] = (await sys(`select id from conversations where kind = 'direct' and pair @> array[$1, $2]::uuid[]`, [jan, tomas]))[0].id;
  id['d.message'] = (await one(jan, 'select send_message($1, $2) id', [id['d.chat'], `Zpráva ${DVOJICE}`])).id;

  tables = (await sys(`select relname n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v') order by 1`)).map((r) => r.n);
  functions = await sys(`select proname as name, oid::regprocedure::text as signature from pg_proc where pronamespace = 'public'::regnamespace`);
});
afterAll(() => db?.end());

describe('kdo co přečte', () => {
  it('zkušební data jsou ve všech tabulkách, jinak by kontrola nic neznamenala', async () => {
    const empty: string[] = [];
    for (const t of tables) if (!(await sys(`select 1 from public.${t} limit 1`)).length) empty.push(t);
    expect(empty).toEqual(['recurring_votes'].filter((t) => empty.includes(t)));
  });

  it('nepřihlášený nemá přístup k žádné tabulce ani funkci', async () => {
    for (const t of tables) await expect(as(db, null, `select 1 from public.${t}`), t).rejects.toThrow(/permission denied/);
    const open = await sys(`select oid::regprocedure::text s from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute')`);
    // Tyhle volá odesílání oznámení a hlídají se tajemstvím z databáze.
    expect(open.map((r) => r.s)).toEqual([]);
  });

  it('majitel vidí svoje, jinak by kontrola nic neznamenala', async () => {
    const all = await readAll(jan);
    expect(where(all, 'chyba:')).toEqual([]);
    for (const t of ['transactions', 'accounts', 'events', 'goals', 'items', 'repairs', 'files', 'recurring_payments', 'categories', 'purchase_items', 'guru_tasks', 'profile_details', 'audit_log', 'calendar_items', 'debt_status', 'goal_entries', 'report_records mine', 'guru mine', 'export_my_data', `find_records ${SOUKROME}`])
      expect(where(all, SOUKROME), t).toContain(t);
    expect(where(all, DVOJICE)).toEqual(expect.arrayContaining(['messages', 'chat_overview', 'export_my_data']));
  });

  it('správce domácnosti vidí jen vybrané a společné, ne soukromé věci a cizí zprávy', async () => {
    const all = await readAll(petr);
    expect(where(all, SOUKROME)).toEqual([]);
    expect(where(all, DVOJICE)).toEqual([]);
    expect(where(all, VYBRANE)).toEqual(expect.arrayContaining(['transactions', 'events', 'goals', 'items', 'repairs', 'files']));
    // Do společných součtů ani do vlastního exportu sdílený osobní záznam nepatří.
    expect(where(all, `Výdaj ${VYBRANE}`)).not.toContain('report_records household');
    expect(all['export_my_data']).not.toContain(`Výdaj ${VYBRANE}`);
  });

  it('další člen vidí jen společné a svou konverzaci', async () => {
    const all = await readAll(tomas);
    expect(where(all, SOUKROME)).toEqual([]);
    expect(where(all, VYBRANE)).toEqual([]);
    expect(where(all, DVOJICE)).toContain('messages');
    for (const t of ['transactions', 'events', 'goals', 'items', 'repairs', 'files', 'messages', 'purchase_items', 'recurring_payments']) expect(where(all, SPOLECNE), t).toContain(t);
  });

  it('cizí domácnost a člověk bez domácnosti nevidí nic, ani jména', async () => {
    for (const user of [eva, samotar]) {
      const all = await readAll(user);
      for (const word of [SOUKROME, VYBRANE, SPOLECNE, DVOJICE, petr, jan, tomas, id.home!, 'Tomáš']) expect(where(all, word), word).toEqual([]);
    }
  });
});

describe('rychlá pravidla čtení', () => {
  it('dávají přesně to samé co společné pravidlo can_view_record', async () => {
    const own = "(owner_id = (select auth.uid()) and household_id is null) or private.can_view_record(owner_id, household_id, visibility, allowed_user_ids)";
    const rules: Record<string, string> = { events: own, goals: own, items: own, repairs: own, recurring_payments: own, transactions: `${own} or (owner_id = (select auth.uid()) and type = 'contribution')`, files: `owner_id = (select auth.uid()) or (entity_id is null and (${own})) or (entity_id is not null and private.can_view_entity(entity_type, entity_id))`, messages: 'private.in_conversation(conversation_id)', purchase_items: 'private.can_use_purchase(purchase_id)' };
    for (const [t, rule] of Object.entries(rules)) {
      const total = (await sys(`select count(*)::int n from ${t}`))[0].n;
      expect(total, t).toBeGreaterThan(0);
      for (const user of [petr, jan, tomas, eva, samotar]) {
        const seen = (await as(db, user, `select id from ${t} order by id`)).map((r) => r.id);
        // Totéž počítané bez RLS starým pravidlem, jen s totožností uživatele.
        await db.query('begin');
        await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
        const want = (await db.query(`select id from ${t} where ${rule} order by id`)).rows.map((r) => r.id);
        await db.query('commit');
        expect(seen, t).toEqual(want);
      }
    }
  });
});

describe('kdo co změní', () => {
  /** Zkusí přepsat i smazat všechno ve všech tabulkách, sloupec po sloupci. */
  async function attack(user: string, filter: (table: string) => string | null) {
    const changed: string[] = [];
    const columns = await sys(`select table_name t, column_name c from information_schema.role_column_grants
      where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE' order by 1, 2`);
    for (const { t, c } of columns) {
      const cond = filter(t);
      if (!cond) continue;
      const rows = await as(db, user, `with x as (update public.${t} set ${c} = ${c} where ${cond} returning 1) select count(*)::int n from x`).catch(() => [{ n: 0 }]);
      if (rows[0]!.n) changed.push(`${t}.${c}`);
    }
    for (const t of tables) {
      const cond = filter(t);
      if (!cond) continue;
      const rows = await as(db, user, `with x as (delete from public.${t} where ${cond} returning 1) select count(*)::int n from x`).catch(() => [{ n: 0 }]);
      if (rows[0]!.n) changed.push(`${t} smazáno`);
    }
    return changed;
  }

  it('cizí domácnost nepřepíše ani nesmaže nic', async () => {
    const mine = new Set((await sys(`select column_name c, table_name t from information_schema.columns where table_schema = 'public'`)).map((r) => `${r.t}.${r.c}`));
    const before = await snapshot();
    const foreign = (t: string) => {
      for (const c of ['user_id', 'owner_id', 'author_id', 'added_by']) if (mine.has(`${t}.${c}`)) return `${c} is distinct from '${eva}'`;
      if (mine.has(`${t}.household_id`)) return `household_id = '${id.home}'`;
      return t === 'households' ? `id = '${id.home}'` : t === 'profiles' ? `id <> '${eva}'` : null;
    };
    expect(await attack(eva, foreign)).toEqual([]);
    expect(await snapshot()).toEqual(before);
  });

  it('správce ani další člen nepřepíše Janovy osobní záznamy, ani když je vidí', async () => {
    const before = await snapshot();
    const personal = ['accounts', 'transactions', 'recurring_payments', 'events', 'goals', 'goal_entries', 'items', 'repairs', 'files', 'categories', 'guru_tasks', 'guru_marks', 'guru_settings', 'user_settings', 'profile_details', 'profile_sharing', 'notification_settings', 'purchases', 'notifications', 'push_subscriptions', 'profiles'];
    for (const user of [petr, tomas]) {
      // Událost sdílenou s vybranými smí správce upravit, proto se tu zkouší jen ta soukromá.
      const bad = await attack(user, (t) => (!personal.includes(t) ? null : t === 'events' ? `id = '${id['s.event']}'` : `${t === 'profiles' ? 'id' : ['guru_tasks', 'guru_marks', 'guru_settings', 'user_settings', 'profile_details', 'profile_sharing', 'notification_settings', 'notifications', 'push_subscriptions', 'goal_entries'].includes(t) ? 'user_id' : 'owner_id'} = '${jan}'`));
      expect(bad).toEqual([]);
    }
    expect(await snapshot()).toEqual(before);
  });

  it('funkce s cizím záznamem skončí chybou a nic nezmění', async () => {
    const before = await snapshot();
    const shares = JSON.stringify([{ user_id: eva, amount: 1000 }]);
    const calls: [string, unknown[]][] = [
      ['select pay_shared_expense($1, $2)', [id['p.bill'], day]],
      ['select unpay_shared_expense($1)', [id['p.bill']]],
      ['select refund_shared_expense($1, 100, $2)', [id['p.bill'], day]],
      ['select add_contribution($1, 100, $2)', [id['p.bill'], day]],
      ['select add_contribution($1, 100, $2, $3)', [id['p.bill'], day, petr]],
      [`select cancel_transaction($1, 'x')`, [id['p.bill']]],
      [`select cancel_transaction($1, 'x')`, [id['s.transaction']]],
      [`select cancel_transaction($1, 'x')`, [id['p.contribution']]],
      [`select save_shared_expense(p_title => 'x', p_amount => 1000, p_shares => $2, p_due_on => $3, p_id => $1)`, [id['p.bill'], shares, day]],
      [`select save_shared_expense(p_title => 'x', p_amount => 1000, p_shares => $1, p_due_on => $2)`, [JSON.stringify([{ user_id: petr, amount: 1000 }]), day]],
      [`select propose_recurring(p_title => 'x', p_amount => 1000, p_shares => $2, p_start_on => $3, p_id => $1)`, [id['p.shared_recurring'], shares, day]],
      [`select vote_recurring($1, 'approved')`, [id['p.shared_recurring']]],
      [`select set_recurring_status($1, 'paused')`, [id['p.shared_recurring']]],
      [`select set_recurring_status($1, 'paused')`, [id['s.recurring']]],
      [`select change_event($1, $2::date + 2, 'all')`, [id['p.event'], day]],
      [`select change_event($1, $2::date + 2, 'all')`, [id['s.event'], day]],
      [`select finish_purchase($1, 1000, $2, p_shares => $3)`, [id['p.purchase'], day, shares]],
      [`select finish_purchase($1, 1000, $2)`, [id['s.purchase'], day]],
      [`select cancel_purchase($1, 'x')`, [id['p.purchase']]],
      [`select send_message($1, 'x')`, [id['p.chat']]],
      [`select send_message($1, 'x')`, [id['d.chat']]],
      ['select pin_message($1, true)', [id['p.message']]],
      [`select create_group('x', $1)`, [[petr, jan]]],
      [`select update_group($1, 'x', $2)`, [id['p.chat'], [eva]]],
      ['select leave_group($1)', [id['p.chat']]],
      ['select revoke_invitation($1)', [id['p.invitation']]],
    ];
    for (const user of [eva, samotar])
      for (const [sql, params] of calls) await expect(as(db, user, sql, params), `${sql} ${JSON.stringify(params)}`).rejects.toThrow(/./);
    await as(db, eva, 'select read_conversation($1)', [id['p.chat']]);
    expect((await one(eva, `select member_report($1, $2, $2, 'day') r`, [jan, day])).r).toBeNull();
    expect(await snapshot()).toEqual(before);
  });

  it('kdo záznam uvidí, určuje jen vlastník, ani správce ho neukáže dalším', async () => {
    const add = async (sql: string, params: unknown[]) => (await one(jan, `${sql} returning id`, params)).id as string;
    const event = await add(`insert into events (title, starts_on, ends_on, unit, visibility, allowed_user_ids) values ('Překvapení', $1, $1, 'week', 'selected', $2)`, [day, [petr]]);
    const goal = await add(`insert into goals (title, target, household_id, visibility, allowed_user_ids) values ('Dárek', 100, $1, 'selected', $2)`, [id.home, [petr]]);
    const item = await add(`insert into items (title, household_id, visibility, allowed_user_ids) values ('Dárek', $1, 'selected', $2)`, [id.home, [petr]]);
    const repair = await add(`insert into repairs (title, household_id, visibility, allowed_user_ids) values ('Dárek', $1, 'selected', $2)`, [id.home, [petr]]);
    const refused = /určuje jen jeho vlastník/;
    for (const [t, x] of [['events', event], ['goals', goal], ['items', item], ['repairs', repair]]) {
      await expect(as(db, petr, `update ${t} set visibility = 'shared', allowed_user_ids = '{}' where id = $1`, [x]), t).rejects.toThrow(refused);
      await expect(as(db, petr, `update ${t} set allowed_user_ids = $2 where id = $1`, [x, [petr, tomas]]), t).rejects.toThrow(refused);
      expect(await as(db, petr, `update ${t} set note = 'upraveno' where id = $1 returning id`, [x]), t).toHaveLength(1);
    }
    const copy = JSON.stringify({ title: 'Překvapení', starts_on: day, ends_on: day, visibility: 'shared', allowed_user_ids: [] });
    await expect(as(db, petr, `select change_event($1, $2, 'one', $3)`, [event, day, copy])).rejects.toThrow(refused);
    const shares = JSON.stringify([jan, petr].map((user_id) => ({ user_id, amount: 50000 })));
    const save = (vis: string, allowed: string[], who = shares) =>
      as(db, petr, `select save_shared_expense(p_title => 'Faktura ${VYBRANE}', p_amount => 100000, p_shares => $2, p_due_on => $3, p_visibility => $4, p_allowed => $5, p_id => $1)`, [id['v.bill'], who, day, vis, allowed]);
    await expect(save('shared', [])).rejects.toThrow(refused);
    await expect(save('selected', [petr, tomas])).rejects.toThrow(refused);
    await save('selected', [petr]);
    // Koho správce přizve k podílu nebo k účasti, ten záznam vidět musí.
    await as(db, petr, 'update events set participant_ids = $2 where id = $1', [event, [tomas]]);
    expect(await as(db, tomas, 'select id from events where id = $1', [event])).toHaveLength(1);
    // Vlastník smí všechno.
    await as(db, jan, `update items set visibility = 'shared', allowed_user_ids = '{}' where id = $1`, [item]);
    expect(await as(db, tomas, 'select id from items where id = $1', [item])).toHaveLength(1);
  });

  it('do vlastního záznamu nejde vložit odkaz na cizí věc', async () => {
    const before = await snapshot();
    const tries: [string, string, unknown[]][] = [
      [petr, `insert into transactions (type, title, amount, occurred_on, account_id) values ('expense', 'x', 100, $1, $2)`, [day, id['s.account']]],
      [petr, `insert into transactions (type, title, amount, occurred_on, account_id) values ('expense', 'x', 100, $1, $2)`, [day, id['v.account']]],
      [petr, `insert into transactions (type, title, amount, occurred_on, category_id) values ('expense', 'x', 100, $1, $2)`, [day, id['s.category']]],
      [petr, `insert into transactions (type, title, amount, occurred_on, parent_id) values ('expense', 'x', 100, $1, $2)`, [day, id['s.transaction']]],
      [petr, `insert into recurring_payments (type, title, amount, start_on, account_id) values ('expense', 'x', 100, $1, $2)`, [day, id['s.account']]],
      [petr, `insert into recurring_payments (type, title, amount, start_on, category_id) values ('expense', 'x', 100, $1, $2)`, [day, id['s.category']]],
      [petr, 'insert into goal_entries (goal_id, amount) values ($1, 100)', [id['s.goal']]],
      [petr, 'insert into goal_entries (goal_id, amount) values ($1, 100)', [id['v.goal']]],
      [petr, `insert into repairs (title, item_id) values ('x', $1)`, [id['s.item']]],
      [petr, `insert into repairs (title, transaction_id) values ('x', $1)`, [id['s.transaction']]],
      [petr, `insert into files (title, path, mime, size, kind, entity_type, entity_id) values ('x', $1, 'image/jpeg', 1, 'receipt', 'transaction', $2)`, [`${petr}/x.jpg`, id['s.transaction']]],
      [petr, `insert into files (title, path, mime, size, kind) values ('x', $1, 'image/jpeg', 1, 'contract')`, [`${jan}/s-${SOUKROME}.jpg`]],
      [petr, `insert into purchase_items (purchase_id, name) values ($1, 'x')`, [id['s.purchase']]],
      [petr, 'insert into guru_marks (transaction_id, exceptional) values ($1, true)', [id['s.transaction']]],
      [petr, `insert into guru_tasks (tip, kind, title, category_id, from_on, to_on) values ('x', 'check', 'x', $1, $2, $2::date + 5)`, [id['s.category'], day]],
      [petr, `insert into messages (conversation_id, body) values ($1, 'x')`, [id['d.chat']]],
      [petr, `select send_message($1, 'x', $2)`, [id['p.chat'], id['d.message']]],
      [petr, `insert into message_reactions (message_id, emoji) values ($1, '👍')`, [id['d.message']]],
      [petr, `insert into events (title, starts_on, ends_on, participant_ids) values ('x', $1, $1, $2)`, [day, [eva]]],
      [petr, `insert into events (title, starts_on, ends_on, responsible_id) values ('x', $1, $1, $2)`, [day, eva]],
      [eva, `insert into goals (title, target, household_id, visibility) values ('x', 100, $1, 'shared')`, [id.home]],
      [eva, `insert into items (title, household_id, visibility) values ('x', $1, 'shared')`, [id.home]],
      [eva, `insert into repairs (title, household_id, visibility) values ('x', $1, 'shared')`, [id.home]],
      [eva, `insert into home_tiles (household_id, name) values ($1, 'x')`, [id.home]],
      [eva, `insert into categories (household_id, name, kind) values ($1, 'x', 'expense')`, [id.home]],
      [tomas, `insert into home_tiles (household_id, name) values ($1, 'x')`, [id.home]],
      [tomas, `update household_members set role = 'admin' where user_id = $1 returning 1/0`, [tomas]],
      [tomas, `delete from household_members where user_id = $1 returning 1/0`, [petr]],
    ];
    const passed: string[] = [];
    for (const [user, sql, params] of tries) await as(db, user, sql, params).then(() => passed.push(`${sql} ${JSON.stringify(params)}`), () => undefined);
    // Poslední dvě projdou bez chyby, protože pravidla žádný řádek nenajdou. Rozhoduje, že se nic nezměnilo.
    expect(passed.filter((p) => !p.includes('household_members'))).toEqual([]);
    expect(await snapshot()).toEqual(before);
  });

  it('soubory v úložišti se řídí stejnými pravidly', async () => {
    for (const [user, key, word] of [[jan, 's', SOUKROME], [jan, 'v', VYBRANE], [petr, 'p', SPOLECNE]] as const)
      for (const name of [`${user}/${key}-${word}.jpg`, `${user}/u-${key}-${word}.jpg`]) await as(db, user, `insert into storage.objects (bucket_id, name) values ('files', $1)`, [name]);
    const names = async (user: string) => (await as(db, user, `select name from storage.objects where bucket_id = 'files'`)).map((r) => r.name).join();
    expect(await names(petr)).not.toContain(SOUKROME);
    expect(await names(petr)).toContain(`u-v-${VYBRANE}`);
    expect(await names(tomas)).not.toMatch(new RegExp(`${SOUKROME}|${VYBRANE}`));
    expect(await names(tomas)).toContain(SPOLECNE);
    expect(await names(eva)).toBe('');
    await expect(as(db, eva, `insert into storage.objects (bucket_id, name) values ('files', $1)`, [`${jan}/podvrh.jpg`])).rejects.toThrow(/row-level security/);
    expect(await as(db, petr, `delete from storage.objects where bucket_id = 'files' and name like $1 returning 1`, [`${jan}/%`])).toEqual([]);
  });

  it('nová funkce bez kontroly tu neprojde: seznam je úplný', () => {
    const checked = /^(accept_invitation|account_balances|add_contribution|balance_series|calendar_items|cancel_purchase|cancel_transaction|change_event|chat_overview|claim_push|create_group|create_household|create_invitation|ensure_planned|ensure_reminders|export_my_data|find_records|finish_purchase|finish_push|guru|guru_compare|guru_plan|leave_group|member_report|open_list|pay_shared_expense|pin_message|propose_recurring|push_key|read_conversation|refund_shared_expense|report|report_records|report_series|revoke_invitation|save_push|save_shared_expense|send_message|set_push_keys|set_recurring_status|settlement|share_summary|shopping_suggestions|tile_summary|unpay_shared_expense|update_group|visible_sections|vote_recurring)$/;
    expect(functions.filter((f) => !checked.test(f.name)).map((f) => f.signature)).toEqual([]);
  });
});
