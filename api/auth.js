/**
 * /api/auth
 *   POST ?action=teacher-login   { login, password }
 *   POST ?action=student-join    { name, code, resumeKey? }   (ro'yxatdan o'tish shart emas)
 *   GET  ?action=group-by-code   &code=XXXXXX                 (guruh nomini ko'rsatish uchun)
 *   GET  ?action=me
 */
import { query } from './_lib/db.js';
import { defineApi, fail, clean } from './_lib/http.js';
import { signSession } from './_lib/auth.js';
import { hashSecret, verifySecret, randomToken, sha256 } from './_lib/auth-core.js';

const DUMMY_HASH = hashSecret('dummy-password');
const normCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const groupLabel = (g) => (g.section ? `${g.name} ${g.section}` : g.name);

export default defineApi({
  'teacher-login': {
    method: 'POST',
    async run({ body }) {
      const login = clean(body.login, 60);
      const password = String(body.password || '').slice(0, 200);
      if (!login || !password) fail(400, 'Login va parolni kiriting');

      const { rows: [t] } = await query(
        `SELECT *, locked_until > now() AS locked FROM teachers WHERE lower(login)=lower($1)`, [login]);
      if (t?.locked) fail(429, "Ko'p urinish. 5 daqiqadan so'ng qayta urining");

      const ok = verifySecret(password, t ? t.password_hash : DUMMY_HASH) && !!t;
      if (!ok) {
        if (t) {
          await query(
            `UPDATE teachers SET fail_count = CASE WHEN fail_count >= 7 THEN 0 ELSE fail_count + 1 END,
               locked_until = CASE WHEN fail_count >= 7 THEN now() + interval '5 minutes' ELSE locked_until END
             WHERE id=$1`, [t.id]);
        }
        fail(401, "Login yoki parol noto'g'ri");
      }
      await query('UPDATE teachers SET fail_count=0, locked_until=NULL WHERE id=$1', [t.id]);
      const user = { role: 'teacher', id: t.id, name: t.name, login: t.login };
      return { session: signSession(user), user };
    },
  },

  'group-by-code': {
    method: 'GET',
    async run({ query: q }) {
      const code = normCode(q.code);
      if (code.length < 4) fail(400, 'Guruh kodi noto\'g\'ri');
      const { rows: [g] } = await query('SELECT name, section FROM groups WHERE code=$1', [code]);
      if (!g) fail(404, 'Bunday guruh topilmadi');
      return { group: { name: g.name, section: g.section, label: groupLabel(g) } };
    },
  },

  'student-join': {
    method: 'POST',
    async run({ body }) {
      const name = clean(body.name, 60);
      const code = normCode(body.code);
      const resumeKey = typeof body.resumeKey === 'string' ? body.resumeKey.slice(0, 100) : '';
      if (name.length < 2) fail(400, 'Ismingizni kiriting');
      if (code.length < 4) fail(400, 'Guruh kodini kiriting');

      const { rows: [g] } = await query('SELECT id, name, section FROM groups WHERE code=$1', [code]);
      if (!g) fail(404, 'Bunday guruh topilmadi. Kodni tekshiring.');

      let { rows: [s] } = await query(
        'SELECT id, name, claim_hash FROM students WHERE group_id=$1 AND lower(name)=lower($2)', [g.id, name]);

      let newKey = null;
      if (!s) {
        newKey = randomToken();
        const r = await query(
          `INSERT INTO students(group_id, name, claim_hash) VALUES ($1,$2,$3)
           ON CONFLICT DO NOTHING RETURNING id, name`, [g.id, name, sha256(newKey)]);
        s = r.rows[0];
        if (!s) fail(409, 'Bu ism band', { needsReset: true });
      } else if (!s.claim_hash) {
        // Ustoz ro'yxatga qo'shgan, hali hech kim kirmagan — birinchi kirgan egallaydi.
        newKey = randomToken();
        await query('UPDATE students SET claim_hash=$2 WHERE id=$1', [s.id, sha256(newKey)]);
      } else if (!resumeKey || sha256(resumeKey) !== s.claim_hash) {
        fail(409, 'Bu ism boshqa qurilmada band. Ustozdan "kirishni tiklash"ni so\'rang yoki boshqa ism kiriting.', { needsReset: true });
      }
      await query('UPDATE students SET last_seen=now() WHERE id=$1', [s.id]);

      const user = { role: 'student', id: s.id, name: s.name };
      return {
        session: signSession(user),
        resumeKey: newKey, // faqat yangi/egallangan bo'lsa; brauzer localStorage'da saqlaydi
        user: { ...user, groupId: g.id, groupName: g.name, groupSection: g.section },
      };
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
