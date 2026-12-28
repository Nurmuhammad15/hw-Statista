// GET /api/health: public liveness probe. Internal configuration is never returned.
import { query } from '../db.js';

let cache = { at: 0, body: null, status: 200 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, status: 'error' });
  }
  if (Date.now() - cache.at < 10_000 && cache.body) return res.status(cache.status).json(cache.body);

  let ok = !!process.env.DATABASE_URL && String(process.env.SESSION_SECRET || '').length >= 16;
  if (ok) {
    try {
      await query('SELECT 1');
    } catch (e) {
      ok = false;
      console.error('[health]', e);
    }
  }
  const body = ok ? { ok: true, status: 'ok' } : { ok: false, status: 'error' };
  cache = { at: Date.now(), body, status: ok ? 200 : 503 };
  return res.status(cache.status).json(body);
}
