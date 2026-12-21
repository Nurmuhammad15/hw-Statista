// GET /api/health: a safe self-check for the person who deploys the site. It never returns secrets, only yes/no flags,
// an error code and a plain-language hint.
import { query } from '../db.js';

const HINTS = {
  ENOTFOUND: 'The database host name cannot be found. Check DATABASE_URL. With Supabase, copy the "Transaction pooler" string from the Connect button.',
  ENETUNREACH: 'The database host cannot be reached (Supabase direct connections are IPv6-only). Use the "Transaction pooler" connection string.',
  EHOSTUNREACH: 'The database host cannot be reached. Use the pooler connection string.',
  ETIMEDOUT: 'The connection to the database timed out. Check DATABASE_URL and that the database project is not paused.',
  ECONNREFUSED: 'The database refused the connection. Check the host and port in DATABASE_URL.',
  '28P01': 'The database password is wrong. Check the password in DATABASE_URL (special characters such as @ or # must be URL-encoded, or use a simpler password).',
  '28000': 'The database rejected the user name. Check the user name in DATABASE_URL.',
  XX000: 'The database says the tenant or user was not found. For Supabase pooler strings the user must look like postgres.<project-ref>.',
  '3D000': 'The database name in DATABASE_URL does not exist.',
  '57P03': 'The database is starting up or paused. Try again in a minute.',
  SCHEMA_CONFLICT: 'This database already contains tables of another application with the same names (for example "attendance"). Create a new empty database for this site and put its connection string into DATABASE_URL.',
  ENOENT: 'The schema file is missing from the deployment (db/schema.sql).',
  ERR_INVALID_URL: 'DATABASE_URL is not a valid connection string.',
};

let cache = { at: 0, body: null, status: 200 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (Date.now() - cache.at < 10_000 && cache.body) return res.status(cache.status).json(cache.body);

  const body = {
    database_url_set: !!process.env.DATABASE_URL,
    session_secret_ok: String(process.env.SESSION_SECRET || '').length >= 16,
    own_schema: process.env.DB_SCHEMA || 'public (default)',
    database: 'not checked',
  };
  const problems = [];
  if (!body.database_url_set) problems.push('DATABASE_URL is not set in Vercel Environment Variables (add it, then redeploy).');
  if (!body.session_secret_ok) problems.push('SESSION_SECRET is missing or shorter than 16 characters (use 32+ random characters, then redeploy).');
  if (process.env.DB_SCHEMA && /:6543\//.test(process.env.DATABASE_URL || '')) {
    problems.push('DB_SCHEMA is set, so use the Supabase "Session pooler" connection string (port 5432), not the Transaction pooler (port 6543).');
  }
  if (body.database_url_set) {
    try {
      await query('SELECT 1');
      body.database = 'ok';
    } catch (e) {
      const code = String(e.code || e.name || 'unknown').slice(0, 30);
      body.database = 'error';
      body.code = code;
      problems.push(HINTS[code] || 'The database returned an error. See Vercel -> Logs for details.');
      console.error('[health]', e);
    }
  }
  if (problems.length) body.hints = problems;
  body.ok = problems.length === 0;
  cache = { at: Date.now(), body, status: body.ok ? 200 : 503 };
  return res.status(cache.status).json(body);
}
