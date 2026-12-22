import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

let db: pg.Client;
let petr: string, jan: string, tomas: string, cizi: string;

const KC = 100;
const today = (shift = 0) => new Date(Date.now() + shift * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
const plus = (day: string, days: number) => new Date(Date.parse(day) + days * 864e5).toISOString().slice(0, 10);
const one = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
const insert = (user: string, table: string, row: Record<string, unknown>) => {
  const keys = Object.keys(row);
  return one(user, `insert into ${table} (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(row)).then((r) => r.id as string);
};
const event = (user: string, row: Record<string, unknown>) =>
  insert(user, 'events', { title: 'Událost', starts_on: today(1), ends_on: row.starts_on ?? today(1), ...row });
const goal = (user: string, row: Record<string, unknown> = {}) => insert(user, 'goals', { title: 'Rezerva', target: 1000 * KC, ...row });
const file = (user: string, row: Record<string, unknown> = {}) =>
  insert(user, 'files', { title: 'Smlouva', path: `${user}/${Math.random()}.pdf`, mime: 'application/pdf', size: 100, ...row });
const sees = async (user: string, table: string, id: string) => (await as(db, user, `select 1 from ${table} where id = $1`, [id])).length === 1;
const whoSees = async (table: string, id: string) => {
  const out: boolean[] = [];
  for (const u of [petr, jan, tomas, cizi]) out.push(await sees(u, table, id));
  return out;
};
const days = async (user: string, from: string, to: string, title: string) =>
  (await as(db, user, 'select day::text, source, id from calendar_items($1, $2) where title = $3 order by day', [from, to, title])).map((r) => r.day as string);
const change = (user: string, id: string, day: string, scope: string, patch: Record<string, unknown> | null = null) =>
  one(user, 'select change_event($1, $2, $3, $4) id', [id, day, scope, patch && JSON.stringify(patch)]).then((r) => r.id as string);
const inbox = async (user: string) => as(db, user, 'select type, title, body, link from notifications order by created_at, title');
const clearInbox = () => db.query('delete from notifications');
const householdId = async (user: string) => (await one(user, 'select household_id id from household_members where user_id = $1', [user])).id as string;

beforeAll(async () => {
  db = await freshDb('planovani');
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

describe('události', () => {
  it('nepřihlášený nemá přístup', async () => {
    for (const t of ['events', 'goals', 'goal_entries', 'goal_status', 'files', 'notifications', 'notification_settings', 'calendar_items(current_date, current_date)', 'ensure_reminders()'])
      await expect(as(db, null, `select * from ${t}`), t).rejects.toThrow(/permission denied/);
  });

  it('soukromá, vybraným a společná; správce do soukromé nevidí', async () => {
    const id = await event(jan, { title: 'Zubař' });
    expect(await whoSees('events', id)).toEqual([false, true, false, false]);
    await as(db, jan, `update events set visibility = 'selected', allowed_user_ids = $2 where id = $1`, [id, [tomas]]);
    expect(await whoSees('events', id)).toEqual([false, true, true, false]);
    await as(db, jan, `update events set visibility = 'shared', allowed_user_ids = '{}' where id = $1`, [id]);
    expect(await whoSees('events', id)).toEqual([true, true, true, false]);
    expect(await days(petr, today(), today(3), 'Zubař')).toEqual([today(1)]);
    expect(await days(cizi, today(), today(3), 'Zubař')).toEqual([]);
  });

  it('účastník a odpovědný událost vždy vidí, cizí člověk být účastníkem nesmí', async () => {
    const id = await event(jan, { visibility: 'selected', allowed_user_ids: [petr], participant_ids: [tomas] });
    expect(await whoSees('events', id)).toEqual([true, true, true, false]);
    await expect(event(jan, { participant_ids: [tomas] })).rejects.toThrow(/Soukromou událost/);
    await expect(event(jan, { visibility: 'shared', participant_ids: [cizi] })).rejects.toThrow(/ostatní členy/);
  });

  it('měnit smí vlastník, odpovědný a správce', async () => {
    const id = await event(jan, { title: 'Revize', visibility: 'shared', responsible_id: tomas });
    const rename = async (u: string, title: string) => (await as(db, u, 'update events set title = $2 where id = $1 returning id', [id, title])).length;
    expect([await rename(petr, 'A'), await rename(jan, 'B'), await rename(tomas, 'C'), await rename(cizi, 'D')]).toEqual([1, 1, 1, 0]);
    await as(db, jan, 'update events set responsible_id = null where id = $1', [id]);
    expect(await rename(tomas, 'E')).toBe(0);
    await expect(as(db, tomas, `insert into events (title, starts_on, ends_on, owner_id) values ('x', current_date, current_date, $1)`, [jan])).rejects.toThrow(/permission denied/);
  });
});

describe('opakované události', () => {
  const start = plus(today(), -21);
  const weekly = (row: Record<string, unknown> = {}) => event(jan, { starts_on: start, unit: 'week', visibility: 'shared', ...row });
  const range = [plus(start, -10), plus(start, 60)] as const;

  it('měsíční série drží poslední den měsíce a přestupný rok', async () => {
    await event(jan, { title: 'Konec měsíce', starts_on: '2027-01-31', unit: 'month' });
    await event(jan, { title: 'Narozeniny', starts_on: '2028-02-29', unit: 'year' });
    expect(await days(jan, '2027-01-01', '2027-05-31', 'Konec měsíce')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    expect(await days(jan, '2028-01-01', '2032-12-31', 'Narozeniny')).toEqual(['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  });

  it('jen jeden termín: ostatní zůstanou', async () => {
    const id = await weekly({ title: 'Úklid A' });
    const day = plus(start, 28);
    await change(jan, id, day, 'one', { title: 'Úklid A', starts_on: plus(day, 1), ends_on: plus(day, 1) });
    expect(await days(petr, ...range, 'Úklid A')).toEqual([0, 7, 14, 21, 29, 35, 42, 49, 56].map((d) => plus(start, d)));
    await change(jan, id, plus(start, 35), 'one');
    expect(await days(petr, ...range, 'Úklid A')).toEqual([0, 7, 14, 21, 29, 42, 49, 56].map((d) => plus(start, d)));
    await expect(change(jan, id, plus(start, 35), 'one')).rejects.toThrow(/už neexistuje/);
  });

  it('tento a následující: předchozí se nezmění, vynechané zůstanou vynechané', async () => {
    const id = await weekly({ title: 'Úklid B', amount: 100 });
    await change(jan, id, plus(start, 49), 'one');
    const next = await change(jan, id, plus(start, 35), 'following', { title: 'Úklid B', amount: 200, starts_on: plus(start, 36), ends_on: plus(start, 36) });
    expect(next).not.toBe(id);
    expect(await days(petr, ...range, 'Úklid B')).toEqual([0, 7, 14, 21, 28, 36, 43, 57].map((d) => plus(start, d)));
    const rows = await as(db, petr, `select day::text, amount from calendar_items($1, $2) where title = 'Úklid B'`, [...range]);
    for (const r of rows) expect(Number(r.amount)).toBe(r.day < plus(start, 36) ? 100 : 200);
  });

  it('celá budoucí série: minulost se nepřepíše, i když se upravuje z minulého termínu', async () => {
    const id = await weekly({ title: 'Úklid C' });
    await change(jan, id, plus(start, 7), 'future', { title: 'Úklid C nový', starts_on: plus(start, 7), ends_on: plus(start, 7) });
    expect(await days(petr, ...range, 'Úklid C')).toEqual([0, 7, 14].map((d) => plus(start, d)));
    expect(await days(petr, ...range, 'Úklid C nový')).toEqual([21, 28, 35, 42, 49, 56].map((d) => plus(start, d)));
  });

  it('zrušení následujících a série, která ještě nezačala', async () => {
    const id = await weekly({ title: 'Úklid D' });
    await change(jan, id, plus(start, 28), 'following');
    expect(await days(petr, ...range, 'Úklid D')).toEqual([0, 7, 14, 21].map((d) => plus(start, d)));
    const later = await weekly({ title: 'Úklid E', starts_on: today(5) });
    expect(await change(jan, later, today(5), 'following', { title: 'Úklid F', starts_on: today(6), ends_on: today(6), every: 2 })).toBe(later);
    expect(await days(petr, today(), today(40), 'Úklid F')).toEqual([6, 20, 34].map((d) => today(d)));
    await change(jan, later, today(6), 'future');
    expect(await days(petr, today(), today(40), 'Úklid F')).toEqual([]);
  });

  it('cizí sérii člen nezmění', async () => {
    const id = await weekly({ title: 'Úklid G' });
    await expect(change(tomas, id, plus(start, 28), 'one')).rejects.toThrow(/nemáte oprávnění/);
    await expect(change(cizi, id, plus(start, 28), 'one')).rejects.toThrow(/nemáte oprávnění/);
  });
});

describe('platby v kalendáři', () => {
  it('splatnosti, výplaty a vzdálené pravidelné platby se promítnou jednou', async () => {
    await as(db, jan, `insert into recurring_payments (type, title, amount, start_on, unit, every, visibility) values ('expense', 'Internet', 50000, $1, 'month', 1, 'private')`, [today(3)]);
    await as(db, jan, 'select ensure_planned()');
    const all = await days(jan, today(), today(200), 'Internet');
    expect(all.length).toBeGreaterThanOrEqual(6);
    expect(new Set(all).size).toBe(all.length);
    expect(await days(petr, today(), today(200), 'Internet')).toEqual([]);
  });
});

describe('cíle', () => {
  it('osobní cíl: ostatní nic nevidí a nepřispívají', async () => {
    const id = await goal(jan);
    expect(await whoSees('goals', id)).toEqual([false, true, false, false]);
    await as(db, jan, 'insert into goal_entries (goal_id, amount) values ($1, 30000)', [id]);
    await expect(as(db, petr, 'insert into goal_entries (goal_id, amount) values ($1, 100)', [id])).rejects.toThrow(/row-level security/);
    // Ani když ho Jan ukáže, na osobní cíl nepřispívá nikdo jiný.
    await as(db, jan, `update goals set visibility = 'shared' where id = $1`, [id]);
    expect(Number((await one(petr, 'select saved from goal_status where id = $1', [id])).saved)).toBe(30000);
    await expect(as(db, petr, 'insert into goal_entries (goal_id, amount) values ($1, 100)', [id])).rejects.toThrow(/row-level security/);
  });

  it('společný cíl: přispívá každý za sebe, vybrat nejde víc, než je uloženo', async () => {
    const id = await goal(petr, { title: 'Dovolená', household_id: await householdId(petr), visibility: 'shared' });
    await clearInbox();
    await as(db, jan, 'insert into goal_entries (goal_id, amount) values ($1, 60000)', [id]);
    await expect(as(db, jan, 'insert into goal_entries (goal_id, amount) values ($1, -60001)', [id])).rejects.toThrow(/nejvýš 600/);
    expect(await inbox(petr)).toEqual([]);
    const { id: entry } = await one(tomas, 'insert into goal_entries (goal_id, amount) values ($1, 40000) returning id', [id]);
    expect((await inbox(petr)).map((n) => n.title)).toEqual(['Cíl splněný: Dovolená']);
    expect((await as(db, jan, 'update goal_entries set cancelled = true where id = $1 returning id', [entry])).length).toBe(0);
    await as(db, tomas, 'update goal_entries set cancelled = true where id = $1', [entry]);
    expect(Number((await one(jan, 'select saved from goal_status where id = $1', [id])).saved)).toBe(60000);
    await expect(as(db, tomas, 'update goal_entries set cancelled = false where id = $1', [entry])).rejects.toThrow(/jen stornovat/);
    expect((await as(db, jan, `update goals set title = 'x' where id = $1 returning id`, [id])).length).toBe(0);
    await expect(as(db, cizi, 'insert into goal_entries (goal_id, amount) values ($1, 100)', [id])).rejects.toThrow();
  });
});

describe('soubory', () => {
  it('dokument má vlastní viditelnost, příloha tu od záznamu', async () => {
    const doc = await file(jan);
    expect(await whoSees('files', doc)).toEqual([false, true, false, false]);
    await as(db, jan, `update files set visibility = 'selected', allowed_user_ids = $2 where id = $1`, [doc, [petr]]);
    expect(await whoSees('files', doc)).toEqual([true, true, false, false]);
    const e = await event(jan, {});
    const photo = await file(jan, { entity_type: 'event', entity_id: e, mime: 'image/jpeg' });
    expect(await whoSees('files', photo)).toEqual([false, true, false, false]);
    await as(db, jan, `update events set visibility = 'shared' where id = $1`, [e]);
    expect(await whoSees('files', photo)).toEqual([true, true, true, false]);
    await expect(file(cizi, { entity_type: 'event', entity_id: e })).rejects.toThrow(/nebyl nalezen/);
    expect((await as(db, petr, 'update files set title = $2 where id = $1 returning id', [doc, 'x'])).length).toBe(0);
    await expect(file(jan, { path: `${petr}/x.pdf` })).rejects.toThrow(/check constraint/);
  });

  it('úložiště se řídí stejnou viditelností', async () => {
    const path = `${jan}/tajne.pdf`;
    await as(db, jan, `insert into storage.objects (bucket_id, name) values ('files', $1)`, [path]);
    await file(jan, { path });
    const can = async (u: string) => (await as(db, u, 'select 1 from storage.objects where name = $1', [path])).length;
    expect([await can(jan), await can(petr), await can(cizi)]).toEqual([1, 0, 0]);
    await expect(as(db, petr, `insert into storage.objects (bucket_id, name) values ('files', $1)`, [`${jan}/podvrh.pdf`])).rejects.toThrow(/row-level security/);
  });
});

describe('upozornění', () => {
  it('nová společná událost přijde účastníkům, ne tomu, kdo ji zapsal', async () => {
    await clearInbox();
    await event(jan, { title: 'Oslava', visibility: 'shared', participant_ids: [tomas, jan] });
    expect([(await inbox(jan)).length, (await inbox(petr)).length]).toEqual([0, 0]);
    expect((await inbox(tomas)).map((n) => [n.type, n.title])).toEqual([['event', 'Nová událost: Oslava']]);
  });

  it('podíl, příspěvek, změna částky a splatnost', async () => {
    await clearInbox();
    const shares = (a: number, b: number) => JSON.stringify([{ user_id: jan, amount: a * KC }, { user_id: petr, amount: b * KC }]);
    const save = (id: string | null, amount: number, s: string) =>
      one(petr, `select save_shared_expense('Topení', $1, $2, $3, null, null, '', '', 'shared', '{}', null, 'expense', $4) id`, [amount * KC, s, today(1), id]).then((r) => r.id as string);
    const id = await save(null, 1000, shares(500, 500));
    expect((await inbox(jan)).map((n) => n.title)).toEqual(['Nový podíl: Topení']);
    expect(await inbox(petr)).toEqual([]);
    await save(id, 1200, shares(600, 600));
    expect((await inbox(jan)).map((n) => n.title.replace(/\s/g, ' '))).toContain('Změna částky: Topení, 1 200 Kč');
    // Připomínka splatnosti přijde jednou, i když se funkce volá opakovaně.
    for (let i = 0; i < 3; i++) await as(db, jan, 'select ensure_reminders()');
    expect((await inbox(jan)).filter((n) => n.type === 'due').map((n) => n.title)).toEqual(['Splatnost zítra: Topení']);
    expect((await inbox(tomas)).length).toBe(0);
  });

  it('vypnutý druh nechodí a cizí upozornění nejde číst', async () => {
    await clearInbox();
    await as(db, tomas, `update notification_settings set disabled = '{event}'`);
    await event(jan, { title: 'Ticho', visibility: 'shared', participant_ids: [tomas, petr] });
    expect((await inbox(tomas)).length).toBe(0);
    expect((await inbox(petr)).length).toBe(1);
    expect((await as(db, cizi, 'select * from notifications')).length).toBe(0);
    expect(await as(db, petr, 'select disabled from notification_settings')).toEqual([{ disabled: [] }]);
    await expect(as(db, petr, `insert into notifications (user_id, type, title) values ($1, 'x', 'x')`, [jan])).rejects.toThrow(/permission denied/);
  });

  it('návrh pravidelné platby a jeho schválení', async () => {
    await clearInbox();
    const s = JSON.stringify([{ user_id: jan, amount: 500 * KC }, { user_id: petr, amount: 500 * KC }]);
    const fn = (await db.query(`select pg_get_function_arguments('public.propose_recurring'::regproc) a`)).rows[0].a as string;
    const names = [...fn.matchAll(/(p_\w+) /g)].map((m) => m[1]!);
    const values: Record<string, unknown> = { p_title: 'Úklid domu', p_amount: 1000 * KC, p_shares: s, p_start_on: today(2), p_unit: 'month', p_every: 1, p_visibility: 'shared', p_allowed: [] };
    const used = names.filter((n) => n in values);
    const { id } = await one(petr, `select propose_recurring(${used.map((n, i) => `${n} => $${i + 1}`).join(', ')}) id`, used.map((n) => values[n]));
    expect((await inbox(jan)).map((n) => [n.type, n.title])).toEqual([['proposal', 'Ke schválení: Úklid domu']]);
    await as(db, jan, `select vote_recurring($1, 'approved', '')`, [id]);
    expect((await inbox(petr)).map((n) => n.title)).toContain('Jan souhlasí: Úklid domu');
  });

  it('připomínka události ve správný čas', async () => {
    await clearInbox();
    const soon = new Date(Date.now() + 30 * 6e4);
    const day = soon.toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
    const time = soon.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Prague' });
    await event(jan, { title: 'Schůzka', starts_on: day, start_time: time, remind: [60] });
    await event(jan, { title: 'Daleko', starts_on: day, start_time: time, remind: [10] });
    await as(db, jan, 'select ensure_reminders()');
    await as(db, petr, 'select ensure_reminders()');
    expect((await inbox(jan)).filter((n) => n.type === 'event').map((n) => n.title)).toEqual(['Schůzka']);
    expect((await inbox(petr)).filter((n) => n.type === 'event')).toEqual([]);
  });
});

describe('odchod člena', () => {
  it('zmizí z účastníků a sdílení, soukromé záznamy mu zůstanou', async () => {
    const shared = await event(jan, { title: 'Porada', visibility: 'shared', participant_ids: [tomas] });
    const forTomas = await event(jan, { title: 'Dárek', visibility: 'selected', allowed_user_ids: [tomas] });
    const own = await event(tomas, { title: 'Moje' });
    const ownGoal = await goal(tomas);
    await as(db, petr, 'delete from household_members where user_id = $1', [tomas]);
    expect(await one(jan, 'select participant_ids from events where id = $1', [shared])).toEqual({ participant_ids: [] });
    expect(await one(jan, 'select visibility, allowed_user_ids from events where id = $1', [forTomas])).toEqual({ visibility: 'private', allowed_user_ids: [] });
    expect([await sees(tomas, 'events', shared), await sees(tomas, 'events', own), await sees(tomas, 'goals', ownGoal)]).toEqual([false, true, true]);
    await db.query('delete from auth.users where id = $1', [tomas]);
    expect((await db.query('select 1 from events where id = $1', [own])).rowCount).toBe(0);
  });
});
