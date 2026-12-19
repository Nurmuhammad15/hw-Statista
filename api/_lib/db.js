import pg from 'pg';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hashSecret } from './auth-core.js';

const url = process.env.DATABASE_URL;
const local = /localhost|127\.0\.0\.1/.test(url || '');

// Serverless'da har chaqiriqda yangi pool ochmaslik uchun global'da saqlaymiz.
const g = globalThis;
export const pool = (g.__statistaPool ??= new pg.Pool({
  connectionString: url,
  ssl: local ? false : { rejectUnauthorized: false },
  max: 3,
  idleTimeoutMillis: 10_000,
}));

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

export async function ensureSchema() {
  if (!url) throw new Error('DATABASE_URL sozlanmagan');
  if (g.__statistaSchema) return g.__statistaSchema;
  g.__statistaSchema = (async () => {
    const sql = readFileSync(fileURLToPath(new URL('../../db/schema.sql', import.meta.url)), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('SELECT pg_advisory_lock(727001)'); // parallel cold-start'lar to'qnashmasligi uchun
      await client.query(sql);
      await seedTeacher(client);
    } finally {
      await client.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
      client.release();
    }
  })().catch((e) => { g.__statistaSchema = null; throw e; });
  return g.__statistaSchema;
}

/** .env dagi TEACHER_LOGIN/PASSWORD bo'yicha birinchi ustozni yaratadi (agar hali yo'q bo'lsa). */
async function seedTeacher(client) {
  const { TEACHER_LOGIN: login, TEACHER_PASSWORD: pass, TEACHER_NAME: name } = process.env;
  if (!login || !pass) return;
  await client.query(
    `INSERT INTO teachers(login, name, password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
    [login.trim(), name || login, hashSecret(pass)],
  );
}
