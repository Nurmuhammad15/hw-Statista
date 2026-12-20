/**
 * /api/auth
 *   POST ?action=teacher-login   { login, password }
 *   POST ?action=admin-login     { login, password, code }   (credentials come from server environment variables only)
 *   POST ?action=student-login   { login, password }   (students are created by their teacher)
 *   GET  ?action=me
 */
import { query } from './_lib/db.js';
import { defineApi, fail, clean } from './_lib/http.js';
import { signSession, pvOf } from './_lib/auth.js';
import { timingSafeEqual } from 'node:crypto';
import { hashSecret, verifySecret, sha256 } from './_lib/auth-core.js';
import { adminConfig, ipAllowed, testMode } from './_lib/admin-config.js';
import { ipOf } from './_lib/ip.js';
import { verifyTotp } from './_lib/totp.js';
import { checkThrottle, checkAdminThrottle, recordFailure } from './_lib/throttle.js';

const DUMMY_HASH = hashSecret('dummy-password');

async function claimTotpStep(step) {
  await query('INSERT INTO admin_state(id, totp_last_step) VALUES (1, 0) ON CONFLICT (id) DO NOTHING');
  const { rowCount } = await query('UPDATE admin_state SET totp_last_step=$1 WHERE id=1 AND totp_last_step < $1', [step]);
  return rowCount === 1;
}

export default defineApi({
  'teacher-login': {
    method: 'POST',
    async run({ req, body }) {
      const login = clean(body.login, 60);
      const password = String(body.password || '').slice(0, 200);
      if (!login || !password) fail(400, 'Enter your username and password');
      await checkThrottle(req);

      const { rows: [t] } = await query(
        `SELECT *, locked_until > now() AS locked FROM teachers WHERE lower(login)=lower($1)`, [login]);
      if (t?.locked) fail(429, 'Too many attempts. Try again in 5 minutes');

      const ok = verifySecret(password, t ? t.password_hash : DUMMY_HASH) && !!t;
      if (!ok) {
        if (t) {
          await query(
            `UPDATE teachers SET fail_count = CASE WHEN fail_count >= 7 THEN 0 ELSE fail_count + 1 END,
               locked_until = CASE WHEN fail_count >= 7 THEN now() + interval '5 minutes' ELSE locked_until END
             WHERE id=$1`, [t.id]);
        }
        await recordFailure(req);
        fail(401, 'Incorrect username or password');
      }
      await query('UPDATE teachers SET fail_count=0, locked_until=NULL WHERE id=$1', [t.id]);
      const user = { role: 'teacher', id: t.id, name: t.name, login: t.login };
      return { session: signSession(user, { pv: pvOf(t.password_hash) }), user };
    },
  },

  'student-login': {
    method: 'POST',
    async run({ req, body }) {
      const login = clean(body.login, 60);
      const password = String(body.password || '').slice(0, 200);
      if (!login || !password) fail(400, 'Enter your username and password');
      await checkThrottle(req);

      const { rows: [s] } = await query(
        `SELECT s.id, s.name, s.password_hash, s.group_id, g.name AS group_name, g.section AS group_section,
                s.locked_until > now() AS locked
           FROM students s JOIN groups g ON g.id = s.group_id
          WHERE lower(s.login)=lower($1)`, [login]);
      if (s?.locked) fail(429, 'Too many attempts. Try again in 5 minutes');

      const ok = verifySecret(password, s?.password_hash || DUMMY_HASH) && !!s?.password_hash;
      if (!ok) {
        if (s) {
          await query(
            `UPDATE students SET fail_count = CASE WHEN fail_count >= 7 THEN 0 ELSE fail_count + 1 END,
               locked_until = CASE WHEN fail_count >= 7 THEN now() + interval '5 minutes' ELSE locked_until END
             WHERE id=$1`, [s.id]);
        }
        await recordFailure(req);
        fail(401, 'Incorrect username or password');
      }
      await query('UPDATE students SET fail_count=0, locked_until=NULL, last_seen=now() WHERE id=$1', [s.id]);

      const user = { role: 'student', id: s.id, name: s.name, groupId: s.group_id, groupName: s.group_name, groupSection: s.group_section };
      return { session: signSession(user, { pv: pvOf(s.password_hash) }), user };
    },
  },

  // The administrator lives only in server environment variables (see api/_lib/admin-config.js).
  // Username, password and the 6-digit authenticator code are sent together, so nothing is revealed about which one was wrong.
  'admin-login': {
    method: 'POST',
    async run({ req, body }) {
      const cfg = adminConfig();
      if (!cfg.configured) fail(503, 'Admin sign-in is not configured on the server');
      if (!ipAllowed(cfg, ipOf(req))) fail(403, 'Admin sign-in is not allowed from this network');
      await checkAdminThrottle(req);

      const login = clean(body.login, 60).toLowerCase();
      const password = String(body.password || '').slice(0, 200);
      const okLogin = timingSafeEqual(Buffer.from(sha256(login)), Buffer.from(sha256(cfg.login.toLowerCase())));
      const okPass = verifySecret(password, cfg.hash);                      // always evaluated (constant work)
      const step = verifyTotp(cfg.totp, body.code, Date.now(), testMode() ? Number(process.env.ADMIN_TOTP_WINDOW) || 1 : 1);
      let ok = okLogin && okPass && step !== null;
      if (ok && !testMode()) ok = await claimTotpStep(step);                // a code can be used only once
      if (!ok) {
        await recordFailure(req, 'admin');
        fail(401, 'Incorrect username, password or code');
      }
      const user = { role: 'admin', id: 0, name: cfg.name, login: cfg.login };
      return { session: signSession(user, { fp: cfg.fp }), user };
    },
  },

  me: {
    method: 'GET',
    auth: 'user',
    async run({ user }) {
      if (user.role === 'student') {
        await query('UPDATE students SET last_seen=now() WHERE id=$1', [user.id]);
      }
      return { user };
    },
  },
});
