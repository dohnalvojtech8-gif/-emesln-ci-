import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

let db: pg.Client;
let petr: string, jan: string, tomas: string, cizi: string;
let household: string;

const invite = async (admin: string, email: string) =>
  (await as(db, admin, 'select create_invitation($1) token', [email]))[0]!.token as string;

beforeAll(async () => {
  db = await freshDb('zaklad');
  petr = await signUp(db, 'petr@test.cz', 'Petr');
  jan = await signUp(db, 'jan@test.cz', 'Jan');
  tomas = await signUp(db, 'Tomas@test.cz', 'Tomáš');
  cizi = await signUp(db, 'cizi@test.cz', 'Cizí');
  household = (await as(db, petr, `select create_household('  U Nováků ') id`))[0]!.id;
  await as(db, jan, 'select accept_invitation($1)', [await invite(petr, 'jan@test.cz')]);
  await as(db, tomas, 'select accept_invitation($1)', [await invite(petr, ' tomas@TEST.cz ')]);
  await as(db, cizi, `select create_household('Jiná')`);
});
afterAll(() => db?.end());

describe('domácnost a pozvánky', () => {
  it('zakladatel je správce, pozvaní jsou členové', async () => {
    const rows = await as(db, jan, 'select user_id, role from household_members');
    expect(Object.fromEntries(rows.map((r) => [r.user_id, r.role]))).toEqual({ [petr]: 'admin', [jan]: 'member', [tomas]: 'member' });
    expect((await as(db, jan, 'select name from households'))[0]!.name).toBe('U Nováků');
  });

  it('jeden uživatel nemůže být ve dvou domácnostech', async () => {
    await expect(as(db, jan, `select create_household('Druhá')`)).rejects.toThrow(/Už jste členem/);
  });

  it('zvát může jen správce', async () => {
    await expect(invite(jan, 'novy@test.cz')).rejects.toThrow(/jen správce/);
    await expect(invite(petr, 'jan@test.cz')).rejects.toThrow(/už je členem/);
  });

  it('pozvánka platí jen jednou, pro správný a ověřený e-mail a do vypršení', async () => {
    const a = await signUp(db, 'a@test.cz', 'A');
    const b = await signUp(db, 'b@test.cz', 'B');
    const neovereny = await signUp(db, 'n@test.cz', 'N', false);
    const accept = (u: string, t: string) => as(db, u, 'select accept_invitation($1)', [t]);

    const old = await invite(petr, 'a@test.cz');
    const token = await invite(petr, 'a@test.cz');
    await expect(accept(a, old)).rejects.toThrow(/neplatí/);
    await expect(accept(b, token)).rejects.toThrow(/neplatí/);
    await expect(accept(neovereny, await invite(petr, 'n@test.cz'))).rejects.toThrow(/neplatí/);

    const expired = await invite(petr, 'b@test.cz');
    await db.query(`update invitations set expires_at = now() - interval '1 minute' where email = 'b@test.cz'`);
    await expect(accept(b, expired)).rejects.toThrow(/neplatí/);

    await accept(a, token);
    await as(db, a, 'delete from household_members where user_id = $1', [a]);
    await expect(accept(a, token)).rejects.toThrow(/neplatí/);
  });

  it('otisk kódu pozvánky nejde přečíst a pozvánky vidí jen správce', async () => {
    await expect(as(db, petr, 'select token_hash from invitations')).rejects.toThrow(/permission denied/);
    expect(await as(db, jan, 'select id from invitations')).toEqual([]);
    expect((await as(db, petr, 'select id from invitations')).length).toBeGreaterThan(0);
  });

  it('člen si nemůže sám přidělit správce ani přidat členství', async () => {
    await as(db, jan, `update household_members set role = 'admin' where user_id = $1`, [jan]);
    const [me] = await as(db, jan, 'select role from household_members where user_id = $1', [jan]);
    expect(me!.role).toBe('member');
    await expect(as(db, cizi, 'insert into household_members (household_id, user_id) values ($1, $2)', [household, cizi])).rejects.toThrow(/permission denied/);
    await as(db, jan, 'delete from household_members where user_id = $1', [tomas]);
    expect(await as(db, petr, 'select 1 from household_members where user_id = $1', [tomas])).toHaveLength(1);
  });

  it('poslední správce nemůže odejít ani se vzdát role', async () => {
    await expect(as(db, petr, `update household_members set role = 'member' where user_id = $1`, [petr])).rejects.toThrow(/alespoň jednoho správce/);
    await expect(as(db, petr, 'delete from household_members where user_id = $1', [petr])).rejects.toThrow(/alespoň jednoho správce/);
  });
});

describe('soukromí', () => {
  it('nepřihlášený a cizí domácnost nevidí nic', async () => {
    await expect(as(db, null, 'select * from profiles')).rejects.toThrow(/permission denied/);
    await expect(as(db, null, `select create_household('x')`)).rejects.toThrow(/permission denied/);
    expect(await as(db, cizi, 'select id from profiles where id <> $1', [cizi])).toEqual([]);
    expect(await as(db, cizi, 'select id from households where id = $1', [household])).toEqual([]);
    expect(await as(db, cizi, 'select id from audit_log where household_id = $1', [household])).toEqual([]);
    expect((await as(db, cizi, 'select visible_sections($1) s', [petr]))[0]!.s).toEqual([]);
  });

  it('osobní přehled respektuje společné, vybrané i soukromé', async () => {
    const bio = (u: string) => as(db, u, 'select bio from profile_details where user_id = $1', [tomas]);
    const share = (v: string, ids: string[]) =>
      as(db, tomas, `update profile_sharing set visibility = $1, allowed_user_ids = $2 where section = 'overview'`, [v, ids]);
    await as(db, tomas, `update profile_details set bio = 'tajné' where user_id = $1`, [tomas]);
    expect(await bio(jan)).toHaveLength(1);
    await share('selected', [jan]);
    expect(await bio(jan)).toHaveLength(1);
    expect(await bio(petr)).toEqual([]);
    await share('private', []);
    expect(await bio(jan)).toEqual([]);
    // Ani správce nemá k soukromým údajům výjimku.
    expect(await bio(petr)).toEqual([]);
    expect(await bio(tomas)).toHaveLength(1);
  });

  it('sdílet lze jen s členy vlastní domácnosti', async () => {
    const share = (id: string) =>
      as(db, jan, `update profile_sharing set visibility = 'selected', allowed_user_ids = $1 where section = 'finances'`, [[id]]);
    await expect(share(cizi)).rejects.toThrow(/jen ostatní členy/);
    await expect(share(jan)).rejects.toThrow(/jen ostatní členy/);
  });

  it('cizí profil, nastavení ani sdílení nejde změnit', async () => {
    await as(db, petr, `update profiles set nickname = 'hack' where id = $1`, [jan]);
    await as(db, petr, `update profile_sharing set visibility = 'shared' where user_id = $1`, [jan]);
    expect((await db.query('select nickname from profiles where id = $1', [jan])).rows[0].nickname).toBe('');
    expect((await db.query(`select visibility from profile_sharing where user_id = $1 and section = 'finances'`, [jan])).rows[0].visibility).toBe('private');
    expect(await as(db, petr, 'select * from user_settings where user_id = $1', [jan])).toEqual([]);
    await expect(as(db, jan, `update profiles set id = $1`, [petr])).rejects.toThrow(/permission denied/);
  });

  it('odchod člena zruší sdílení v obou směrech', async () => {
    const d = await signUp(db, 'd@test.cz', 'D');
    await as(db, d, 'select accept_invitation($1)', [await invite(petr, 'd@test.cz')]);
    await as(db, jan, `update profile_sharing set visibility = 'selected', allowed_user_ids = $1 where section = 'loans'`, [[d]]);
    await as(db, d, `update profile_sharing set visibility = 'selected', allowed_user_ids = $1 where section = 'loans'`, [[jan]]);
    await as(db, petr, 'delete from household_members where user_id = $1', [d]);
    const { rows } = await db.query(`select visibility, allowed_user_ids a from profile_sharing where section = 'loans' and user_id = any ($1)`, [[jan, d]]);
    expect(rows).toEqual([{ visibility: 'private', a: [] }, { visibility: 'private', a: [] }]);
    expect(await as(db, d, 'select id from profiles where id <> $1', [d])).toEqual([]);
  });

  it('fotky: nahrát jen do své složky, vidí je jen domácnost', async () => {
    const put = (u: string, folder: string) =>
      as(db, u, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${folder}/a.webp`]);
    await put(jan, jan);
    await expect(put(jan, petr)).rejects.toThrow(/row-level security/);
    expect(await as(db, petr, 'select 1 from storage.objects')).toHaveLength(1);
    expect(await as(db, cizi, 'select 1 from storage.objects')).toEqual([]);
    await expect(as(db, jan, 'update profiles set avatar_path = $1 where id = $2', [`${petr}/a.webp`, jan])).rejects.toThrow(/check constraint/);
  });
});

describe('historie změn', () => {
  it('nejde upravit, smazat ani podvrhnout, ani s plnými právy k databázi', async () => {
    await expect(as(db, petr, 'delete from audit_log')).rejects.toThrow(/permission denied/);
    await expect(as(db, petr, `insert into audit_log (operation, entity_type, entity_id, scope) values ('x','x','x','shared')`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`update audit_log set summary = 'x'`)).rejects.toThrow(/nelze upravovat/);
    await expect(db.query('delete from audit_log')).rejects.toThrow(/nelze upravovat/);
    await expect(db.query('truncate audit_log')).rejects.toThrow(/nelze upravovat/);
  });

  it('ukládá původní a novou hodnotu a beze změny nic nezapíše', async () => {
    await as(db, jan, `update profiles set nickname = 'Honza' where id = $1`, [jan]);
    const last = () => as(db, petr, `select user_id, before, after from audit_log where entity_type = 'profile' order by id desc`);
    const rows = await last();
    expect(rows[0]).toEqual({ user_id: jan, before: { nickname: '' }, after: { nickname: 'Honza' } });
    await as(db, jan, `update profiles set nickname = 'Honza' where id = $1`, [jan]);
    expect(await last()).toHaveLength(rows.length);
  });

  it('soukromé změny vidí jen jejich autor', async () => {
    await as(db, jan, `update user_settings set theme = 'emerald' where user_id = $1`, [jan]);
    const q = `select summary from audit_log where entity_type = 'user_settings'`;
    expect(await as(db, jan, q)).toHaveLength(1);
    expect(await as(db, petr, q)).toEqual([]);
  });

  it('ve společné historii není e-mail ani otisk pozvánky', async () => {
    const rows = await as(db, jan, `select * from audit_log where entity_type = 'invitation'`);
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toMatch(/@test|token/i);
  });

  it('přežije smazání účtu', async () => {
    const e = await signUp(db, 'e@test.cz', 'E');
    await as(db, e, `update user_settings set theme = 'clean' where user_id = $1`, [e]);
    await db.query('delete from auth.users where id = $1', [e]);
    expect((await db.query('select 1 from audit_log where user_id = $1', [e])).rows).toHaveLength(1);
  });
});

describe('živá synchronizace', () => {
  const read = async (user: string, topic: string) => {
    await db.query('begin');
    await db.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('realtime.topic', $2, true)`, [user, topic]);
    await db.query('set local role authenticated');
    const { rows } = await db.query('select payload from realtime.messages where topic = $1', [topic]);
    await db.query('rollback');
    return rows;
  };
  it('kanál domácnosti slyší jen její členové, osobní kanál jen vlastník', async () => {
    expect((await read(jan, `household:${household}`)).length).toBeGreaterThan(0);
    expect(await read(cizi, `household:${household}`)).toEqual([]);
    expect((await read(jan, `user:${jan}`)).length).toBeGreaterThan(0);
    expect(await read(petr, `user:${jan}`)).toEqual([]);
  });
  it('zpráva nenese žádná data, jen typ záznamu', async () => {
    const { rows } = await db.query('select distinct jsonb_object_keys(payload) k from realtime.messages');
    expect(rows).toEqual([{ k: 'entity' }]);
  });
});
