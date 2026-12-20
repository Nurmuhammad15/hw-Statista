// Kripto yordamchilar (DB'ga bog'liq emas — skriptlar ham ishlatadi).
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const sha256 = (s) => createHash('sha256').update(String(s)).digest('hex');

export function hashSecret(plain, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(String(plain), salt, 32).toString('hex')}`;
}
export function verifySecret(plain, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hex] = stored.split(':');
  const a = Buffer.from(scryptSync(String(plain), salt, 32).toString('hex'));
  const b = Buffer.from(`${hex}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET is not set (at least 16 characters, 32+ recommended)');
  if (s.length < 32 && !globalThis.__secretWarned) { globalThis.__secretWarned = true; console.warn('[security] SESSION_SECRET is shorter than 32 characters. Use a long random value.'); }
  return s;
};

/** HMAC imzolangan token: base64url(payload).base64url(sig) */
export function signToken(payload, ttlMs) {
  const body = { ...payload, iat: Date.now(), exp: Date.now() + ttlMs };
  const data = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = createHmac('sha256', secret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token, typ) {
  if (!token || typeof token !== 'string') return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = createHmac('sha256', secret()).update(data).digest('base64url');
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const p = JSON.parse(Buffer.from(data, 'base64url').toString());
    if (p.typ !== typ || !p.exp || Date.now() > p.exp) return null;
    return p;
  } catch { return null; }
}

export const randomToken = (bytes = 24) => randomBytes(bytes).toString('base64url');
export const randomId = () => randomBytes(12).toString('hex');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 0/O, 1/I yo'q
export function randomCode(len = 6) {
  const b = randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[b[i] % ALPHABET.length];
  return s;
}
