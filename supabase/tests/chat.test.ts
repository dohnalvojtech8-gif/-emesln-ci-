import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, freshDb, signUp } from './helpers.js';

let db: pg.Client;
let petr: string, jan: string, tomas: string, cizi: string;
const one = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params))[0]!;
interface Chat {
  id: string;
  kind: string;
  unread: number;
  members: { user_id: string }[];
  last_text: string;
}
const chats = async (user: string): Promise<Chat[]> => (await one(user, 'select chat_overview() r')).r;
const direct = async (user: string, other: string) => (await chats(user)).find((c) => c.kind === 'direct' && c.members.some((m) => m.user_id === other))!;
const shared = async (user: string) => (await chats(user)).find((c) => c.kind === 'shared')!;
const send = async (user: string, conversation: string, body: string, reply: string | null = null) => (await one(user, 'select send_message($1, $2, $3) id', [conversation, body, reply])).id as string;
const notes = (user: string) => as(db, user, `select title, body, link from notifications where type = 'chat' order by created_at`);
const join = async (user: string, email: string) => {
  const { token } = await one(petr, 'select create_invitation($1) token', [email]);
  await as(db, user, 'select accept_invitation($1)', [token]);
};

beforeAll(async () => {
  db = await freshDb('chat');
  petr = await signUp(db, 'petr@test.cz', 'Petr');
  jan = await signUp(db, 'jan@test.cz', 'Jan');
  tomas = await signUp(db, 'tomas@test.cz', 'Tomáš');
  cizi = await signUp(db, 'cizi@test.cz', 'Cizí');
  await as(db, petr, `select create_household('Novákovi')`);
  await join(jan, 'jan@test.cz');
  await join(tomas, 'tomas@test.cz');
  await as(db, cizi, `select create_household('Jiná')`);
});
afterAll(() => db?.end());

describe('konverzace', () => {
  it('společný chat a soukromé dvojice vzniknou samy', async () => {
    for (const user of [petr, jan, tomas]) expect((await chats(user)).map((c) => c.kind).sort()).toEqual(['direct', 'direct', 'shared']);
    expect((await shared(jan)).members).toHaveLength(3);
    expect(await chats(cizi)).toHaveLength(1);
  });
  it('soukromou konverzaci čte jen dvojice, ani správce ne', async () => {
    const c = await direct(jan, tomas);
    await send(jan, c.id, 'Dárek pro Petra');
    expect(await as(db, tomas, 'select body from messages')).toHaveLength(1);
    for (const user of [petr, cizi]) {
      expect(await as(db, user, 'select * from messages')).toHaveLength(0);
      expect(await as(db, user, 'select * from conversations where id = $1', [c.id])).toHaveLength(0);
      await expect(send(user, c.id, 'x')).rejects.toThrow();
      await expect(as(db, user, 'select read_conversation($1)', [c.id])).resolves.toBeDefined();
    }
    expect((await notes(petr)).length).toBe(0);
  });
  it('za jiného psát nejde a zakázané operace ani přímým dotazem', async () => {
    const c = await shared(jan);
    await expect(as(db, jan, 'insert into messages (conversation_id, author_id, body) values ($1, $2, $3)', [c.id, petr, 'x'])).rejects.toThrow(/permission denied/);
    await expect(as(db, jan, `insert into conversation_members (conversation_id, user_id) values ($1, $2)`, [(await direct(petr, tomas)).id, jan])).rejects.toThrow(/permission denied/);
    await expect(as(db, jan, 'delete from messages')).rejects.toThrow(/permission denied/);
    await expect(send(jan, c.id, '   ')).rejects.toThrow();
  });
});

describe('zprávy', () => {
  it('nepřečtené, upozornění a přečtení', async () => {
    const c = await shared(petr);
    await send(petr, c.id, 'Kdo vezme odpadky?');
    await send(petr, c.id, 'Ozvěte se');
    expect(await shared(jan)).toMatchObject({ unread: 2, last_text: 'Ozvěte se' });
    expect((await shared(petr)).unread).toBe(0);
    // Jedna konverzace = jedno upozornění s poslední zprávou.
    const mine = (await notes(jan)).filter((n) => n.link === `/chat/${c.id}`);
    expect(mine).toEqual([{ title: 'Petr (společný chat)', body: 'Ozvěte se', link: `/chat/${c.id}` }]);
    await as(db, jan, 'select read_conversation($1)', [c.id]);
    expect((await shared(jan)).unread).toBe(0);
    expect(await as(db, jan, `select 1 from notifications where link = $1 and read_at is null`, [`/chat/${c.id}`])).toHaveLength(0);
  });
  it('ztlumená konverzace neupozorňuje', async () => {
    const c = await shared(tomas);
    await as(db, tomas, 'update conversation_members set muted = true where conversation_id = $1', [c.id]);
    await as(db, tomas, 'delete from notifications');
    await send(petr, c.id, 'Ticho');
    expect(await notes(tomas)).toHaveLength(0);
    await expect(as(db, tomas, `update conversation_members set last_read_at = now() where conversation_id = $1`, [c.id])).rejects.toThrow(/permission denied/);
  });
  it('odpověď jen ve stejné konverzaci', async () => {
    const c = await shared(jan);
    const first = await send(jan, c.id, 'Koupím chleba');
    await send(petr, c.id, 'Díky', first);
    await expect(send(petr, (await direct(petr, jan)).id, 'Díky', first)).rejects.toThrow(/stejné konverzace/);
  });
  it('úprava a smazání jen vlastní, obsah po smazání zmizí', async () => {
    const c = await shared(jan);
    const id = await send(jan, c.id, 'Překlpe');
    await as(db, jan, 'update messages set body = $2 where id = $1', [id, 'Překlep']);
    expect(await one(petr, 'select body, edited_at is not null edited from messages where id = $1', [id])).toEqual({ body: 'Překlep', edited: true });
    expect(await as(db, petr, `update messages set body = 'x' where id = $1 returning id`, [id])).toHaveLength(0);
    await as(db, jan, 'update messages set deleted_at = now() where id = $1', [id]);
    expect(await one(petr, 'select body, search from messages where id = $1', [id])).toEqual({ body: '', search: '' });
    await expect(as(db, jan, `update messages set body = 'zpět' where id = $1`, [id])).rejects.toThrow(/Smazanou/);
  });
  it('reakce, připnutí a hledání bez háčků', async () => {
    const c = await shared(jan);
    const id = await send(jan, c.id, 'Přišla účtenka za elektřinu');
    await as(db, petr, `insert into message_reactions (message_id, emoji) values ($1, '👍')`, [id]);
    await expect(as(db, petr, `insert into message_reactions (message_id, emoji) values ($1, 'x')`, [id])).rejects.toThrow();
    await expect(as(db, cizi, `insert into message_reactions (message_id, emoji) values ($1, '👍')`, [id])).rejects.toThrow();
    await as(db, tomas, 'select pin_message($1, true)', [id]);
    expect(await as(db, petr, 'select id from messages where pinned_at is not null')).toEqual([{ id }]);
    await expect(as(db, cizi, 'select pin_message($1, true)', [id])).rejects.toThrow(/nebyla nalezena/);
    expect(await as(db, petr, `select id from messages where search like '%uctenka%'`)).toHaveLength(1);
    expect(await as(db, cizi, `select id from messages where search like '%uctenka%'`)).toHaveLength(0);
  });
  it('přílohu vidí jen účastníci', async () => {
    const c = await direct(jan, petr);
    const path = `${jan}/hlas.webm`;
    const files = JSON.stringify([{ title: 'Hlasová zpráva', path, mime: 'audio/webm', size: 1000 }]);
    await as(db, jan, `select send_message($1, '', null, null, null, $2)`, [c.id, files]);
    expect((await direct(petr, jan)).last_text).toBe('Příloha');
    expect(await as(db, petr, 'select path from files')).toEqual([{ path }]);
    expect(await as(db, tomas, 'select path from files')).toHaveLength(0);
    // Cizí složku ani zakázaný typ nejde podstrčit.
    await expect(as(db, petr, `select send_message($1, '', null, null, null, $2)`, [c.id, files])).rejects.toThrow();
    await expect(as(db, jan, `select send_message($1, '', null, null, null, $2)`, [c.id, JSON.stringify([{ title: 'x', path: `${jan}/x.html`, mime: 'text/html', size: 1 }])])).rejects.toThrow();
  });
});

describe('záznamy do zprávy', () => {
  it('nabídnou se jen ty, které uživatel sám vidí', async () => {
    await as(db, jan, `insert into transactions (type, title, amount, occurred_on) values ('expense', 'Dárek babičce', 89000, current_date)`);
    const found = await as(db, jan, `select type, title, link from find_records('babicce')`);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ type: 'transaction', title: 'Dárek babičce' });
    expect(await as(db, petr, `select * from find_records('babicce')`)).toHaveLength(0);
    expect(await as(db, jan, `select * from find_records('%')`)).toHaveLength(0);
  });
});

describe('skupiny', () => {
  it('zakládá kdokoli, spravuje zakladatel, odejít smí každý', async () => {
    const { id } = await one(jan, `select create_group('Opravy domu', $1) id`, [[petr]]);
    expect((await chats(petr)).find((c) => c.id === id)!.members).toHaveLength(2);
    expect((await chats(tomas)).some((c) => c.id === id)).toBe(false);
    await expect(as(db, jan, `select create_group('X', $1)`, [[cizi]])).rejects.toThrow(/jen členy domácnosti/);
    await expect(as(db, jan, `select create_group('X', '{}')`)).rejects.toThrow(/aspoň jednoho/);
    await expect(as(db, petr, `select update_group($1, 'Jinak', $2)`, [id, [jan]])).rejects.toThrow(/zakladatel/);
    await as(db, jan, `select update_group($1, 'Opravy', $2)`, [id, [petr, tomas]]);
    expect((await chats(tomas)).some((c) => c.id === id)).toBe(true);
    await as(db, jan, 'select leave_group($1)', [id]);
    expect((await chats(jan)).some((c) => c.id === id)).toBe(false);
    // Zakladatel odešel, spravuje kdokoli ze zbylých.
    await as(db, petr, `select update_group($1, 'Opravy', $2)`, [id, [petr, tomas]]);
    await expect(as(db, petr, 'select leave_group($1)', [(await shared(petr)).id])).rejects.toThrow(/jen ze skupiny/);
  });
  it('kdo odejde z domácnosti, nevidí nic; ostatním historie zůstane', async () => {
    const c = await direct(petr, tomas);
    await send(tomas, c.id, 'Na památku');
    await as(db, petr, 'delete from household_members where user_id = $1', [tomas]);
    expect(await chats(tomas)).toEqual([]);
    expect(await as(db, tomas, 'select * from messages')).toHaveLength(0);
    expect(await as(db, petr, 'select body from messages where conversation_id = $1', [c.id])).toEqual([{ body: 'Na památku' }]);
    await join(tomas, 'tomas@test.cz');
    expect((await chats(tomas)).filter((x) => x.kind === 'direct')).toHaveLength(2);
  });
  it('zrušený účet zprávy ostatním nesmaže', async () => {
    await db.query('delete from auth.users where id = $1', [tomas]);
    expect(await as(db, petr, `select author_id from messages where body = 'Na památku'`)).toEqual([{ author_id: null }]);
  });
});
