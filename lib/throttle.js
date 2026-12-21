// Brute-force protection for sign-in endpoints (in addition to per-account lockouts).
import { query } from './db.js';
import { fail } from './http.js';
import { ipOf } from './ip.js';
import { testMode } from './admin-config.js';

const LIMIT = Number(process.env.LOGIN_FAIL_LIMIT) || 30;   // failed teacher/student sign-ins per IP per 10 minutes

export { ipOf };

export async function checkThrottle(req) {
  const { rows: [r] } = await query(
    `SELECT count(*)::int AS n FROM login_attempts WHERE ip=$1 AND created_at > now() - interval '10 minutes'`, [ipOf(req)]);
  if (r.n >= LIMIT) fail(429, 'Too many failed attempts from this network. Try again in 10 minutes');
}

export async function recordFailure(req, kind = 'user') {
  await query('INSERT INTO login_attempts(ip, kind) VALUES ($1,$2)', [ipOf(req), kind]);
  if (Math.random() < 0.02) await query(`DELETE FROM login_attempts WHERE created_at < now() - interval '1 day'`);
}

/** Admin sign-in is much stricter: 5 failures per IP or 20 failures overall within 15 minutes lock it. */
export async function checkAdminThrottle(req) {
  const { rows: [r] } = await query(
    `SELECT count(*) FILTER (WHERE ip=$1)::int AS mine, count(*)::int AS total
       FROM login_attempts WHERE kind='admin' AND created_at > now() - interval '15 minutes'`, [ipOf(req)]);
  const k = testMode() ? 1000 : 1;
  if (r.mine >= 5 * k || r.total >= 20 * k) fail(429, 'Too many failed admin sign-ins. Try again in 15 minutes');
}
