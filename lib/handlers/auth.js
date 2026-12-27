/**
 * /api/auth
 *   POST ?action=teacher-login   { login, password }
 *   POST ?action=admin-passkey-login-options  { login, password }
 *   POST ?action=admin-passkey-login          { flow, response }
 *   POST ?action=admin-passkey-bootstrap-options { login, password, setupToken }
 *   POST ?action=admin-passkey-bootstrap      { flow, response }
 *   POST ?action=student-login   { login, password }   (students are created by their teacher)
 *   GET  ?action=me
 */
import { query } from '../db.js';
import { defineApi, fail, clean } from '../http.js';
import { signSession, pvOf } from '../auth.js';
import { hashSecret, verifySecret } from '../auth-core.js';
import {
  beginAdminPasskeyAdd,
  beginAdminPasskeyBootstrap,
  beginAdminPasskeyLogin,
  beginAdminPasswordLogin,
  finishAdminPasskeyAddAuthorization,
  finishAdminPasskeyLogin,
  finishAdminPasskeyRegistration,
} from '../admin-passkeys.js';
import { checkThrottle, recordFailure } from '../throttle.js';

const DUMMY_HASH = hashSecret('dummy-password');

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

  'admin-password-login': {
    method: 'POST',
    run: ({ req, res, body }) => beginAdminPasswordLogin(req, res, body),
  },

  'admin-passkey-login-options': {
    method: 'POST',
    run: ({ req, body }) => beginAdminPasskeyLogin(req, body),
  },

  'admin-passkey-login': {
    method: 'POST',
    run: ({ req, res, body }) => finishAdminPasskeyLogin(req, res, body),
  },

  'admin-passkey-bootstrap-options': {
    method: 'POST',
    run: ({ req, body }) => beginAdminPasskeyBootstrap(req, body),
  },

  'admin-passkey-bootstrap': {
    method: 'POST',
    run: ({ req, res, body }) => finishAdminPasskeyRegistration(req, res, body, 'bootstrap'),
  },

  'admin-passkey-add-options': {
    method: 'POST',
    auth: 'admin',
    run: ({ req }) => beginAdminPasskeyAdd(req),
  },

  'admin-passkey-add': {
    method: 'POST',
    auth: 'admin',
    run: ({ req, res, body }) => finishAdminPasskeyRegistration(req, res, body, 'add'),
  },

  'admin-passkey-add-verify': {
    method: 'POST',
    auth: 'admin',
    run: ({ req, body }) => finishAdminPasskeyAddAuthorization(req, body),
  },

  me: {
    method: 'GET',
    auth: 'user',
    async run({ user }) {
      if (user.role === 'student') {
        await query('UPDATE students SET last_seen=now() WHERE id=$1', [user.id]);
      }
      if (user.role === 'admin') return { user };
      // Har ochilishda sessiya yana 30 kunga uzayadi (parol o'zgarsa, baribir bekor bo'ladi).
      const { rows: [row] } = await query(`SELECT password_hash FROM ${user.role === 'teacher' ? 'teachers' : 'students'} WHERE id=$1`, [user.id]);
      return { user, session: signSession(user, { pv: pvOf(row.password_hash) }) };
    },
  },
});
