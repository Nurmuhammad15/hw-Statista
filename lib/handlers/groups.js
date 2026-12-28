/**
 * /api/groups — faqat ustoz.
 * Har bir guruh (name + section) alohida qator. Bir xil nomli parallel guruhlar mumkin.
 */
import { query } from '../db.js';
import { defineApi, fail, clean, id } from '../http.js';
import { randomCode, hashSecret } from '../auth-core.js';

async function ownGroup(groupId, teacherId) {
  if (!groupId) fail(400, 'Invalid group');
  const { rows: [g] } = await query('SELECT * FROM groups WHERE id=$1 AND teacher_id=$2', [groupId, teacherId]);
  if (!g) fail(404, 'Group not found');
  return g;
}

async function uniqueCode() {
  for (let i = 0; i < 8; i++) {
    const code = randomCode(6);
    const { rowCount } = await query('SELECT 1 FROM groups WHERE code=$1', [code]);
    if (!rowCount) return code;
  }
  fail(500, 'Could not generate a code, please try again');
}

const LOGIN_RE = /^[A-Za-z0-9._-]{3,30}$/;
const checkLogin = (v) => {
  const login = clean(v, 30);
  if (!LOGIN_RE.test(login)) fail(400, 'Username must be 3–30 characters: letters, numbers, dot, dash or underscore');
  return login;
};
const checkPassword = (v) => {
  const pw = String(v || '');
  if (pw.length < 8 || pw.length > 100) fail(400, 'Password must be 8–100 characters');
  return pw;
};

const mapGroup = (g) => ({
  id: g.id, name: g.name, section: g.section,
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
      if (!name) fail(400, 'Enter a group name');
      const code = await uniqueCode();
      try {
        const { rows: [g] } = await query(
          'INSERT INTO groups(teacher_id, name, section, code) VALUES ($1,$2,$3,$4) RETURNING *',
          [user.id, name, section, code]);
        return { group: mapGroup(g) };
      } catch (e) {
        if (e.code === '23505') fail(409, 'A group with this name already exists. Enter a different section (A, B, 1, 2...).');
        throw e;
      }
    },
  },

  update: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const g = await ownGroup(id(body.id), user.id);
      const name = clean(body.name, 60) || g.name;
      const section = body.section === undefined ? g.section : clean(body.section, 20);
      try {
        const { rows: [u] } = await query(
          'UPDATE groups SET name=$2, section=$3 WHERE id=$1 RETURNING *', [g.id, name, section]);
        return { group: mapGroup(u) };
      } catch (e) {
        if (e.code === '23505') fail(409, 'A group with this name already exists');
        throw e;
      }
    },
  },

  delete: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const g = await ownGroup(id(body.id), user.id);
      await query('DELETE FROM groups WHERE id=$1', [g.id]);
      return {};
    },
  },

  students: {
    method: 'GET',
    auth: 'teacher',
    async run({ user, query: q }) {
      const g = await ownGroup(id(q.group_id), user.id);
      const { rows } = await query(
        `SELECT s.id, s.name, s.target_band, s.last_seen, s.login, (s.password_hash IS NOT NULL) AS has_password,
                COALESCE((SELECT sum(points) FROM point_events p WHERE p.student_id=s.id),0)::int AS points,
                (SELECT count(*) FROM submissions b WHERE b.student_id=s.id AND b.status IN ('submitted','graded'))::int AS submitted
           FROM students s WHERE s.group_id=$1 ORDER BY lower(s.name)`, [g.id]);
      return { group: mapGroup(g), students: rows.map((r) => ({
        id: r.id, name: r.name, login: r.login, hasPassword: r.has_password, points: r.points, submitted: r.submitted, lastSeen: r.last_seen,
      })) };
    },
  },

  'add-student': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const g = await ownGroup(id(body.group_id), user.id);
      const name = clean(body.name, 60);
      if (name.length < 2) fail(400, "Enter the student's name");
      const login = checkLogin(body.login);
      const password = checkPassword(body.password);
      try {
        const { rows: [st] } = await query(
          'INSERT INTO students(group_id, name, login, password_hash) VALUES ($1,$2,$3,$4) RETURNING id, name, login',
          [g.id, name, login, hashSecret(password)]);
        return { student: st };
      } catch (e) {
        if (e.code === '23505') {
          if (String(e.constraint || '').includes('login')) fail(409, 'This username is already taken');
          fail(409, 'A student with this name is already in the group');
        }
        throw e;
      }
    },
  },

  'remove-student': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const studentId = id(body.student_id);
      if (!studentId) fail(400, 'Invalid student');
      const { rowCount } = await query(
        `DELETE FROM students s USING groups g WHERE s.id=$1 AND g.id=s.group_id AND g.teacher_id=$2`,
        [studentId, user.id]);
      if (!rowCount) fail(404, 'Student not found');
      return {};
    },
  },

  // Teacher sets a new username and/or password for a student.
  'set-credentials': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const studentId = id(body.student_id);
      if (!studentId) fail(400, 'Invalid student');
      const params = [studentId, user.id];
      const sets = [];
      if (body.login !== undefined && String(body.login).trim() !== '') { params.push(checkLogin(body.login)); sets.push(`login=$${params.length}`); }
      if (body.password) { params.push(hashSecret(checkPassword(body.password))); sets.push(`password_hash=$${params.length}`); }
      if (!sets.length) fail(400, 'Nothing to update');
      try {
        const { rowCount } = await query(
          `UPDATE students s SET ${sets.join(', ')}, fail_count=0, locked_until=NULL FROM groups g
            WHERE s.id=$1 AND g.id=s.group_id AND g.teacher_id=$2`, params);
        if (!rowCount) fail(404, 'Student not found');
      } catch (e) {
        if (e.code === '23505') fail(409, 'This username is already taken');
        throw e;
      }
      return {};
    },
  },

  'move-student': {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const target = await ownGroup(id(body.group_id), user.id);
      const studentId = id(body.student_id);
      if (!studentId) fail(400, 'Invalid student');
      try {
        const { rowCount } = await query(
          `UPDATE students s SET group_id=$3 FROM groups g
            WHERE s.id=$1 AND g.id=s.group_id AND g.teacher_id=$2`, [studentId, user.id, target.id]);
        if (!rowCount) fail(404, 'Student not found');
      } catch (e) {
        if (e.code === '23505') fail(409, 'A student with this name is already in the group');
        throw e;
      }
      return {};
    },
  },
});
