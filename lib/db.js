import pg from 'pg';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const url = process.env.DATABASE_URL;
const local = /localhost|127\.0\.0\.1/.test(url || '');

// Serverless'da har chaqiriqda yangi pool ochmaslik uchun global'da saqlaymiz.
const g = globalThis;
// Optional: keep this application's tables in their own schema (DB_SCHEMA=statista) so it can share a database with
// another application without touching its tables. Use a session-mode connection (Supabase "Session pooler", port 5432).
const rawSchema = String(process.env.DB_SCHEMA || '').trim().toLowerCase();
if (rawSchema && !/^[a-z_][a-z0-9_]{0,30}$/.test(rawSchema)) throw new Error('DB_SCHEMA may contain only a-z, 0-9 and _');
export const dbSchema = rawSchema;

export const pool = (g.__statistaPool ??= (() => {
  const p = new pg.Pool({
    connectionString: url,
    ssl: local ? false : { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,   // fail fast with an error code instead of hanging until the function times out
  });
  if (dbSchema) p.on('connect', (client) => { client.query(`SET search_path TO ${dbSchema}`).catch(() => {}); });
  return p;
})());

export const query = async (text, params) => {
  await ensureSchema();
  return pool.query(text, params);
};

/** Tranzaksiya: fn(client) muvaffaqiyatli bo'lsa COMMIT, aks holda ROLLBACK. */
export async function tx(fn) {
  await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// A column that our tables always have. If a table with the same name exists WITHOUT it, the database belongs to another
// application (e.g. an old "attendance" table) and creating our tables would fail or damage data.
const SIGNATURE = { teachers: 'login', schools: 'name', groups: 'code', students: 'group_id', lessons: 'teacher_id', attendance: 'lesson_id', homework: 'group_id', submissions: 'homework_id', notifications: 'student_id', files: 'owner_kind' };

async function assertNoForeignTables(client) {
  const { rows } = await client.query(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ANY($1)`,
    [Object.keys(SIGNATURE)]);
  const cols = new Map();
  for (const r of rows) (cols.get(r.table_name) ?? cols.set(r.table_name, new Set()).get(r.table_name)).add(r.column_name);
  const clash = Object.entries(SIGNATURE).filter(([t, c]) => cols.has(t) && !cols.get(t).has(c)).map(([t]) => t);
  if (clash.length) {
    const e = new Error(`This database already contains other tables with the same names: ${clash.join(', ')}. Use an empty database.`);
    e.code = 'SCHEMA_CONFLICT';
    throw e;
  }
}

export async function ensureSchema() {
  if (!url) throw new Error('DATABASE_URL is not set');
  if (g.__statistaSchema) return g.__statistaSchema;
  g.__statistaSchema = (async () => {
    const sql = readFileSync(fileURLToPath(new URL('../db/schema.sql', import.meta.url)), 'utf8');
    const client = await pool.connect();
    try {
      // One transaction with a transaction-level lock: parallel cold starts do not collide, and it also works behind
      // connection poolers in transaction mode (Supabase / PgBouncer), where session-level locks are unreliable.
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(727001)');
      if (dbSchema) await client.query(`CREATE SCHEMA IF NOT EXISTS ${dbSchema}`);
      await assertNoForeignTables(client);
      await client.query(sql);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  })().catch((e) => { g.__statistaSchema = null; throw e; });
  return g.__statistaSchema;
}
