import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const url = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:54329/postgres';

/** Založí čistou databázi a spustí v ní všechny migrace, stejně jako v Supabase. */
export async function freshDb(name: string): Promise<pg.Client> {
  const DB = `nas_domov_test_${name}`;
  const root = new pg.Client(url);
  await root.connect();
  await root.query(`drop database if exists ${DB} with (force)`);
  await root.query(`create database ${DB}`);
  await root.end();

  const target = new URL(url);
  target.pathname = `/${DB}`;
  const db = new pg.Client(target.toString());
  await db.connect();
  await db.query(readFileSync(path.join(here, '00_supabase_mock.sql'), 'utf8'));
  const dir = path.join(here, '../migrations');
  for (const file of readdirSync(dir).sort()) await db.query(readFileSync(path.join(dir, file), 'utf8'));
  return db;
}

/** Založí účet tak, jak to dělá registrace. */
export async function signUp(db: pg.Client, email: string, firstName: string, confirmed = true): Promise<string> {
  const res = await db.query(
    `insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ($1, $2, $3) returning id`,
    [email, confirmed ? new Date() : null, { first_name: firstName, last_name: 'Novák' }],
  );
  return res.rows[0].id as string;
}

/** Provede dotaz s právy přihlášeného uživatele (null = nepřihlášený), jako přímý požadavek na API. */
export async function as<T = Record<string, any>>(db: pg.Client, user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.query('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? '']);
    await db.query(`set local role ${user ? 'authenticated' : 'anon'}`);
    const res = await db.query(sql, params);
    await db.query('commit');
    return res.rows as T[];
  } catch (err) {
    await db.query('rollback');
    throw err;
  }
}
