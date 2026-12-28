import { authenticate } from './auth.js';

export class HttpError extends Error {
  constructor(status, msg, extra = {}) {
    super(msg);
    this.status = status;
    this.extra = extra;
  }
}
export const fail = (status, msg, extra) => { throw new HttpError(status, msg, extra); };

/** Matnni tozalash (HTML belgilarisiz, uzunligi cheklangan). */
export const clean = (v, max = 200) =>
  typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '';
export const cleanMultiline = (v, max = 5000) =>
  typeof v === 'string' ? v.replace(/[<>]/g, '').trim().slice(0, max) : '';
export const int = (v, def = null) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
};
/** Positive 32-bit integer IDs only. Rejects NaN, negatives, zero and overflow. */
export const id = (v) => {
  if (typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 2147483647) return v;
  if (typeof v === 'string' && /^[1-9]\d{0,9}$/.test(v.trim())) {
    const n = Number(v.trim());
    return n <= 2147483647 ? n : null;
  }
  return null;
};
export const httpsUrl = (v, max = 500) => {
  if (typeof v !== 'string') return '';
  const raw = v.trim().slice(0, max);
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    return u.href.slice(0, max);
  } catch { return ''; }
};
export const fileIdFromUrl = (v) => {
  const m = /^\/api\/files\?action=get&id=([A-Za-z0-9_-]{8,64})$/.exec(String(v || ''));
  return m ? m[1] : '';
};

/**
 * Bitta fayl = bitta serverless funksiya. `actions` — { actionName: { method, auth, run } }.
 *  auth: 'none' | 'teacher' | 'student' | 'admin' | 'user' | 'room'
 *  run(ctx) obyekt qaytaradi -> { ok: true, ...obyekt }
 */
export function defineApi(actions) {
  return async function handler(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    const send = (code, body) => res.status(code).json(body);
    try {
      const action = String(req.query?.action || '');
      const def = actions[action];
      if (!def) return send(404, { ok: false, msg: 'Unknown action' });
      if (def.method && req.method !== def.method) return send(405, { ok: false, msg: `${def.method} required` });

      const ctx = { req, res, query: req.query || {}, body: req.body && typeof req.body === 'object' ? req.body : {} };
      const mode = def.auth || 'none';
      if (mode !== 'none') {
        const who = await authenticate(req, mode);
        if (!who) return send(401, { ok: false, msg: 'Sign-in required. Please sign in again.' });
        Object.assign(ctx, who); // ctx.user yoki ctx.room
      }
      const out = await def.run(ctx);
      if (res.writableEnded || res.headersSent) return undefined;
      return send(200, { ok: true, ...(out || {}) });
    } catch (e) {
      if (e instanceof HttpError) return send(e.status, { ok: false, msg: e.message, ...e.extra });
      console.error(`[api] ${req.url}:`, e);
      return send(500, { ok: false, msg: 'Server error' });
    }
  };
}
