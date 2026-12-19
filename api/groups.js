/**
 * /api/groups — faqat ustoz.
 * Har bir guruh (name + section) alohida qator. Bir xil nomli parallel guruhlar mumkin.
 */
import { query } from './_lib/db.js';
import { defineApi, fail, clean, int } from './_lib/http.js';
import { randomCode } from './_lib/auth-core.js';

async function ownGroup(id, teacherId) {
  const { rows: [g] } = await query('SELECT * FROM groups WHERE id=$1 AND teacher_id=$2', [id, teacherId]);
  if (!g) fail(404, 'Guruh topilmadi');
  return g;
}

async function uniqueCode() {
  for (let i = 0; i < 8; i++) {
    const code = randomCode(6);
    const { rowCount } = await query('SELECT 1 FROM groups WHERE code=$1', [code]);
    if (!rowCount) return code;
  }
  fail(500, 'Kod yaratib bo\'lmadi, qayta urining');
}

const mapGroup = (g) => ({
  id: g.id, name: g.name, section: g.section, code: g.code,
  label: g.section ? `${g.name} ${g.section}` : g.name,
  studentCount: Number(g.student_count ?? 0), createdAt: g.created_at,
  liveLessonId: g.live_lesson_id || null,
});

export default defineApi({
  list: {
    method: 'GET',
    auth: 'teacher',
    async run({ user }) {
      const { rows } = await query(
        `SELECT g.*, (SELECT count(*) FROM students s WHERE s.group_id=g.id) AS student_count,
                (SELECT l.id FROM lessons l WHERE l.group_id=g.id AND l.status='live' AND l.ends_by>now() LIMIT 1) AS live_lesson_id
           FROM groups g WHERE g.teacher_id=$1 ORDER BY lower(g.name), lower(g.section)`, [user.id]);
      return { groups: rows.map(mapGroup) };
    },
  },

  create: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const name = clean(body.name, 60);
      const section = clean(body.section, 20);
      if (!name) fail(400, 'Guruh nomini kiriting');
      const code = await uniqueCode();
      try {
        const { rows: [g] } = await query(
          'INSERT INTO groups(teacher_id, name, section, code) VALUES ($1,$2,$3,$4) RETURNING *',
          [user.id, name, section, code]);
        return { group: mapGroup(g) };
      } catch (e) {
        if (e.code === '23505') fail(409, 'Bunday nomli guruh allaqachon bor. Boshqa bo\'lim (A, B, 1, 2...) kiriting.');
        throw e;
      }
    },
  },

  update: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const g = await ownGroup(int(body.id), user.id);
      const name = clean(body.name, 60) || g.name;
      const section = body.section === undefined ? g.section : clean(body.section, 20);
      try {
        const { rows: [u] } = await query(
          'UPDATE groups SET name=$2, section=$3 WHERE id=$1 RETURNING *', [g.id, name, section]);
        return { group: mapGroup(u) };
      } catch (e) {
        if (e.code === '23505') fail(409, 'Bunday nomli guruh allaqachon bor');
        throw e;
      }
    },
  },

  delete: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const g = await ownGroup(int(body.id), user.id);
      await query('DELETE FROM groups WHERE id=$1', [g.id]);
      return {};
    },
  },

  'regen-code': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const g = await ownGroup(int(body.id), user.id);
      const { rows: [u] } = await query('UPDATE groups SET code=$2 WHERE id=$1 RETURNING *', [g.id, await uniqueCode()]);
      return { group: mapGroup(u) };
    },
  },

  students: {
    method: 'GET',
    auth: 'teacher',
    async run({ user, query: q }) {
      const g = await ownGroup(int(q.group_id), user.id);
      const { rows } = await query(
        `SELECT s.id, s.name, s.target_band, s.last_seen, (s.claim_hash IS NOT NULL) AS claimed,
                COALESCE((SELECT sum(points) FROM point_events p WHERE p.student_id=s.id),0)::int AS points,
                (SELECT count(*) FROM submissions b WHERE b.student_id=s.id AND b.status IN ('submitted','graded'))::int AS submitted
           FROM students s WHERE s.group_id=$1 ORDER BY lower(s.name)`, [g.id]);
      return { group: mapGroup(g), students: rows.map((r) => ({
        id: r.id, name: r.name, points: r.points, submitted: r.submitted, claimed: r.claimed, lastSeen: r.last_seen,
      })) };
    },
  },

  'add-students': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const g = await ownGroup(int(body.group_id), user.id);
      const names = [...new Set((Array.isArray(body.names) ? body.names : String(body.names || '').split('\n'))
        .map((n) => clean(n, 60)).filter((n) => n.length >= 2))].slice(0, 100);
      if (!names.length) fail(400, 'Ismlarni kiriting');
      const { rowCount } = await query(
        `INSERT INTO students(group_id, name) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`, [g.id, names]);
      return { added: rowCount };
    },
  },

  'remove-student': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const { rowCount } = await query(
        `DELETE FROM students s USING groups g WHERE s.id=$1 AND g.id=s.group_id AND g.teacher_id=$2`,
        [int(body.student_id), user.id]);
      if (!rowCount) fail(404, "O'quvchi topilmadi");
      return {};
    },
  },

  // Ism boshqa qurilmada band bo'lib qolganda ustoz kirishni tiklaydi.
  'reset-student': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const { rowCount } = await query(
        `UPDATE students s SET claim_hash=NULL FROM groups g
          WHERE s.id=$1 AND g.id=s.group_id AND g.teacher_id=$2`, [int(body.student_id), user.id]);
      if (!rowCount) fail(404, "O'quvchi topilmadi");
      return {};
    },
  },

  'move-student': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const target = await ownGroup(int(body.group_id), user.id);
      try {
        const { rowCount } = await query(
          `UPDATE students s SET group_id=$3 FROM groups g
            WHERE s.id=$1 AND g.id=s.group_id AND g.teacher_id=$2`, [int(body.student_id), user.id, target.id]);
        if (!rowCount) fail(404, "O'quvchi topilmadi");
      } catch (e) {
        if (e.code === '23505') fail(409, 'Bu guruhda shu ismli o\'quvchi bor');
        throw e;
      }
      return {};
    },
  },
});
