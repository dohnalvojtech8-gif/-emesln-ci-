import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

let db: pg.Client;
let petr: string, jan: string, tomas: string;
const one = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
const count = async (table: string) => Number((await db.query(`select count(*) c from ${table}`)).rows[0].c);
const today = async () => (await db.query('select private.today()::text d')).rows[0].d as string;

const P256 = 'B'.repeat(87);
const AUTH = 'a'.repeat(22);
const endpoint = (x: string) => `https://fcm.googleapis.com/fcm/send/${x}`;
const save = (user: string, x: string) => as(db, user, 'select save_push($1, $2, $3, $4)', [endpoint(x), P256, AUTH, 'Telefon']);

beforeAll(async () => {
  db = await freshDb('dokonceni');
  petr = await signUp(db, 'petr@test.cz', 'Petr');
  jan = await signUp(db, 'jan@test.cz', 'Jan');
  tomas = await signUp(db, 'tomas@test.cz', 'Tomáš');
  await as(db, petr, `select create_household('Novákovi')`);
  for (const [user, email] of [[jan, 'jan@test.cz'], [tomas, 'tomas@test.cz']] as const) {
    const { token } = await one(petr, 'select create_invitation($1) token', [email]);
    await as(db, user, 'select accept_invitation($1)', [token]);
  }
  const day = await today();
  await as(db, petr, `insert into transactions (type, title, amount, occurred_on) values ('expense', 'Petrův oběd', 20000, $1)`, [day]);
  await as(db, jan, `insert into transactions (type, title, amount, occurred_on) values ('income', 'Janova výplata', 3000000, $1)`, [day]);
  await as(db, jan, `insert into transactions (type, title, amount, occurred_on, visibility, allowed_user_ids) values ('expense', 'Janův dárek', 50000, $1, 'selected', array[$2::uuid])`, [day, petr]);
  await as(db, petr, `select save_shared_expense(p_title => 'Elektřina', p_amount => 300000, p_shares => $1, p_due_on => $2, p_visibility => 'shared', p_allowed => '{}')`, [
    JSON.stringify([petr, jan, tomas].map((id) => ({ user_id: id, amount: 100000 }))),
    day,
  ]);
  const chat = (await one(petr, `select id from conversations where kind = 'shared'`)).id;
  await as(db, petr, 'select send_message($1, $2)', [chat, 'Ahoj']);
  await as(db, jan, 'select send_message($1, $2)', [chat, 'Nazdar']);
});
afterAll(() => db?.end());

describe('export vlastních dat', () => {
  it('obsahuje vlastní a společné záznamy, ne cizí osobní, ani když je člen sdílí', async () => {
    const { r } = await one(petr, 'select export_my_data() r');
    expect(r.transactions.map((t: any) => t.title).sort()).toEqual(['Elektřina', 'Petrův oběd']);
    expect(r.transaction_shares).toHaveLength(3);
    expect(r.messages.map((m: any) => m.body)).toEqual(['Ahoj']);
    expect(r.members).toHaveLength(3);
    expect(r.profile.first_name).toBe('Petr');
    expect(JSON.stringify(r)).not.toMatch(/Janova výplata|Janův dárek|Nazdar|@test\.cz/);
  });
  it('nepřihlášený export nedostane', async () => {
    await expect(as(db, null, 'select export_my_data()')).rejects.toThrow(/permission denied/);
  });
});

describe('oznámení do zavřené aplikace', () => {
  const secret = async () => (await db.query('select secret from private.push_setup')).rows[0].secret as string;
  const service = async (sql: string, params: unknown[]) => {
    await db.query('set role service_role');
    try {
      return (await db.query(sql, params)).rows[0];
    } finally {
      await db.query('reset role');
    }
  };
  const claim = async () => (await service('select claim_push($1) r', [await secret()])).r;
  const notify = (user: string, title: string) => db.query(`select private.notify($1, 'member', $2, 'text', '/clenove')`, [user, title]);
  beforeEach(async () => {
    await db.query('delete from notifications');
    await db.query('delete from push_subscriptions');
    await db.query(`update notification_settings set quiet_from = null, quiet_to = null, disabled = '{}'`);
  });

  it('bez klíčů nic nevyzvedne, klíče jde zapsat jen jednou a soukromý nikdo neuvidí', async () => {
    await save(petr, 'a');
    await notify(petr, 'První');
    expect(await claim()).toEqual({ keys: null, items: [] });
    await service('select set_push_keys($1, $2, $3)', [await secret(), 'verejny', 'soukromy']);
    await service('select set_push_keys($1, $2, $3)', [await secret(), 'jiny', 'jiny']);
    expect((await claim()).keys).toEqual({ public: 'verejny', private: 'soukromy' });
    expect((await one(petr, 'select push_key() k')).k).toBeNull();
    await db.query(`update private.push_setup set url = 'http://localhost/push'`);
    expect((await one(petr, 'select push_key() k')).k).toBe('verejny');
    await db.query(`update private.push_setup set url = null`);
    await expect(as(db, petr, 'select * from private.push_setup')).rejects.toThrow(/permission denied/);
  });
  it('každé upozornění se vyzvedne právě jednou a jen pro zařízení svého příjemce', async () => {
    await save(petr, 'a');
    await save(petr, 'b');
    await save(jan, 'c');
    await notify(petr, 'Pro Petra');
    await notify(tomas, 'Bez zařízení');
    const { items } = await claim();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: 'Pro Petra', link: '/clenove', silent: false });
    expect(items[0].devices.map((d: any) => d.endpoint).sort()).toEqual([endpoint('a'), endpoint('b')]);
    expect((await claim()).items).toEqual([]);
    // Neúspěšné se vrátí do fronty, zrušené zařízení zmizí.
    await service('select finish_push($1, $2, $3)', [await secret(), [items[0].devices[0].id], [items[0].id]]);
    expect((await claim()).items[0].devices).toHaveLength(1);
  });
  it('nové zařízení nedostane starší upozornění', async () => {
    await notify(petr, 'Starší');
    await save(petr, 'a');
    await notify(petr, 'Novější');
    expect((await claim()).items.map((i: any) => i.title)).toEqual(['Novější']);
  });
  it('přečtené se neposílá, v tichém režimu počká, vypnutý druh vůbec nevznikne', async () => {
    await save(petr, 'a');
    await notify(petr, 'Přečtené');
    await as(db, petr, 'update notifications set read_at = now()');
    expect((await claim()).items).toEqual([]);
    await db.query(`update notification_settings set quiet_from = (now() at time zone 'Europe/Prague')::time - interval '1 hour', quiet_to = (now() at time zone 'Europe/Prague')::time + interval '1 hour' where user_id = $1`, [petr]);
    await notify(petr, 'V noci');
    expect((await claim()).items).toEqual([]);
    await db.query('update notification_settings set quiet_from = null, quiet_to = null');
    expect((await claim()).items.map((i: any) => i.title)).toEqual(['V noci']);
    await db.query(`update notification_settings set disabled = '{member}'`);
    await notify(petr, 'Vypnuté');
    expect((await claim()).items).toEqual([]);
  });
  it('cizí volání neprojde a adresa musí patřit prohlížeči', async () => {
    await expect(service('select claim_push($1)', ['spatne'])).rejects.toThrow(/Neplatné volání/);
    for (const user of [petr, null]) await expect(as(db, user, `select claim_push('x')`)).rejects.toThrow(/permission denied/);
    await expect(as(db, petr, 'select save_push($1, $2, $3)', ['https://utocnik.cz/?fcm.googleapis.com/', P256, AUTH])).rejects.toThrow();
    await expect(as(db, petr, 'select save_push($1, $2, $3)', ['http://fcm.googleapis.com/x', P256, AUTH])).rejects.toThrow();
    await save(petr, 'a');
    await expect(as(db, petr, 'select p256dh, auth from push_subscriptions')).rejects.toThrow(/permission denied/);
    expect(await as(db, jan, 'select id from push_subscriptions')).toHaveLength(0);
  });
  it('po přihlášení jiného člena na stejném telefonu patří zařízení jemu', async () => {
    await save(petr, 'a');
    await save(jan, 'a');
    expect(await as(db, petr, 'select id from push_subscriptions')).toHaveLength(0);
    expect(await as(db, jan, 'select id from push_subscriptions')).toHaveLength(1);
  });
  it('pravidelná úloha projde a staré upozornění už nepošle', async () => {
    await save(petr, 'a');
    await notify(petr, 'Včerejší');
    await db.query(`update notifications set created_at = now() - interval '1 day'`);
    await db.query('select private.tick()');
    expect((await claim()).items.filter((i: any) => i.title === 'Včerejší')).toEqual([]);
  });
});

describe('denní záloha a obnova', () => {
  const backup = async () => (await db.query('select private.make_backup() id')).rows[0].id;
  const restore = (id: string, replace: boolean) => db.query('select private.restore_backup($1, $2) r', [id, replace]).then((r) => r.rows[0].r);
  const dump = async () => (await db.query(`select jsonb_object_agg(k, (select jsonb_agg(x order by x::text) from jsonb_array_elements(v) x)) t from private.backups b, jsonb_each(b.tables) e (k, v) where id = $1`, [await backup()])).rows[0].t;

  it('vrátí smazané řádky a nic jiného nezmění', async () => {
    const before = await dump();
    const id = await backup();
    await db.query(`delete from transactions where title = 'Elektřina'`);
    await db.query('delete from messages');
    expect(await count('transaction_shares')).toBe(0);
    const done = await restore(id, false);
    expect(done).toMatchObject({ transactions: 1, transaction_shares: 3, messages: 2 });
    expect(await dump()).toEqual(before);
  });
  it('s náhradou vrátí přesný stav i po úpravách a přidání', async () => {
    const before = await dump();
    const id = await backup();
    await db.query(`update transactions set note = 'omyl'`);
    await as(db, petr, `insert into transactions (type, title, amount, occurred_on) values ('expense', 'Navíc', 100, $1)`, [await today()]);
    await restore(id, true);
    expect(await dump()).toEqual(before);
    // Pravidla po obnově zase platí.
    await expect(db.query(`insert into transactions (type, title, amount, occurred_on, category_id) values ('expense', 'x', 1, now(), gen_random_uuid())`)).rejects.toThrow();
  });
  it('zrušený účet obnova nevrátí a nenechá po něm viset osobní data', async () => {
    const id = await backup();
    await db.query('delete from auth.users where id = $1', [tomas]);
    await restore(id, true);
    for (const table of ['profile_details', 'household_members', 'conversation_members', 'user_settings', 'guru_settings']) {
      expect((await db.query(`select 1 from ${table} where user_id = $1`, [tomas])).rowCount).toBe(0);
    }
    expect((await db.query('select 1 from profiles where id = $1', [tomas])).rowCount).toBe(0);
    // Finanční historie domácnosti zůstává celá, i s podílem bývalého člena.
    expect((await db.query('select 1 from transaction_shares where user_id = $1', [tomas])).rowCount).toBe(1);
  });
  it('k zálohám se z aplikace nikdo nedostane', async () => {
    for (const user of [petr, jan]) await expect(as(db, user, 'select * from private.backups')).rejects.toThrow(/permission denied/);
    for (const call of ['make_backup()', 'restore_backup(1, true)', 'tick()']) await expect(as(db, petr, `select private.${call}`)).rejects.toThrow(/permission denied/);
  });
  it('drží se čtrnáct dní', async () => {
    await db.query(`update private.backups set made_at = now() - interval '15 days'`);
    await backup();
    expect(await count('private.backups')).toBe(1);
  });
});
