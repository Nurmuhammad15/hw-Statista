/**
 * /api/admin — administrators only.
 *   GET  overview                 totals + schools + all teachers (with student counts)
 *   GET  school        ?id=       one school with its teachers
 *   POST school-create / school-update / school-delete
 *   POST teacher-create / teacher-update / teacher-delete
 *   POST legacy-import            { school, name, login, password }  copy the previous app's data under a teacher
 */
import { query, dbSchema } from '../db.js';
import { defineApi, fail, clean, id } from '../http.js';
import { hashSecret } from '../auth-core.js';
import { importLegacyData } from '../legacy-run.js';

const LOGIN_RE = /^[A-Za-z0-9._-]{3,30}$/;
const checkLogin = (v) => {
  const login = clean(v, 30);
  if (!LOGIN_RE.test(login)) fail(400, 'Username must be 3–30 characters: letters, numbers, dot, dash or underscore');
  return login;
};
const checkPassword = (v, min = 8) => {
  const pw = String(v || '');
  if (pw.length < min || pw.length > 100) fail(400, `Password must be ${min}–100 characters`);
  return pw;
};
const schoolName = (v) => {
  const name = clean(v, 80);
  if (name.length < 2) fail(400, 'Enter the school name');
  return name;
};

const TEACHER_SELECT = `
  SELECT t.id, t.name, t.login, t.school_id, sc.name AS school_name, t.created_at,
         (SELECT count(*) FROM groups g WHERE g.teacher_id=t.id)::int AS groups,
         (SELECT count(*) FROM students s JOIN groups g ON g.id=s.group_id WHERE g.teacher_id=t.id)::int AS students
    FROM teachers t LEFT JOIN schools sc ON sc.id=t.school_id`;
const mapTeacher = (r) => ({
  id: r.id, name: r.name, login: r.login, schoolId: r.school_id, schoolName: r.school_name,
  groups: r.groups, students: r.students, createdAt: r.created_at,
});

async function schoolExists(id) {
  const { rowCount } = await query('SELECT 1 FROM schools WHERE id=$1', [id]);
  if (!rowCount) fail(404, 'School not found');
}

export default defineApi({
  overview: {
    method: 'GET',
    auth: 'admin',
    async run() {
      const { rows: [t] } = await query(
        `SELECT (SELECT count(*) FROM schools)::int AS schools, (SELECT count(*) FROM teachers)::int AS teachers,
                (SELECT count(*) FROM students)::int AS students, (SELECT count(*) FROM groups)::int AS groups`);
      const { rows: schools } = await query(
        `SELECT sc.id, sc.name, count(DISTINCT t.id)::int AS teachers, count(st.id)::int AS students
           FROM schools sc LEFT JOIN teachers t ON t.school_id=sc.id
                           LEFT JOIN groups g ON g.teacher_id=t.id
                           LEFT JOIN students st ON st.group_id=g.id
          GROUP BY sc.id ORDER BY lower(sc.name)`);
      const { rows: teachers } = await query(`${TEACHER_SELECT} ORDER BY lower(sc.name) NULLS LAST, lower(t.name)`);
      return { totals: t, schools, teachers: teachers.map(mapTeacher) };
    },
  },

  school: {
    method: 'GET',
    auth: 'admin',
    async run({ query: q }) {
      const schoolId = id(q.id);
      if (!schoolId) fail(400, 'Invalid school');
      const { rows: [school] } = await query('SELECT id, name FROM schools WHERE id=$1', [schoolId]);
      if (!school) fail(404, 'School not found');
      const { rows } = await query(`${TEACHER_SELECT} WHERE t.school_id=$1 ORDER BY lower(t.name)`, [school.id]);
      const teachers = rows.map(mapTeacher);
      return { school: { ...school, teachers: teachers.length, students: teachers.reduce((n, x) => n + x.students, 0) }, teachers };
    },
  },

  'school-create': {
    method: 'POST',
    auth: 'admin',
    async run({ body }) {
      const name = schoolName(body.name);
      try {
        const { rows: [school] } = await query('INSERT INTO schools(name) VALUES ($1) RETURNING id, name', [name]);
        return { school };
      } catch (e) {
        if (e.code === '23505') fail(409, 'A school with this name already exists');
        throw e;
      }
    },
  },

  'school-update': {
    method: 'POST',
    auth: 'admin',
    async run({ body }) {
      const name = schoolName(body.name);
      try {
        const schoolId = id(body.id);
        if (!schoolId) fail(400, 'Invalid school');
        const { rowCount } = await query('UPDATE schools SET name=$2 WHERE id=$1', [schoolId, name]);
        if (!rowCount) fail(404, 'School not found');
      } catch (e) {
        if (e.code === '23505') fail(409, 'A school with this name already exists');
        throw e;
      }
      return {};
    },
  },

  'school-delete': {
    method: 'POST',
    auth: 'admin',
    async run({ body }) {
      const schoolId = id(body.id);
      if (!schoolId) fail(400, 'Invalid school');
      await schoolExists(schoolId);
      const { rows: [{ n }] } = await query('SELECT count(*)::int AS n FROM teachers WHERE school_id=$1', [schoolId]);
      if (n) fail(409, 'This school still has teachers. Move or delete them first.');
      await query('DELETE FROM schools WHERE id=$1', [schoolId]);
      return {};
    },
  },

  'teacher-create': {
    method: 'POST',
    auth: 'admin',
    async run({ body }) {
      const schoolId = id(body.school_id);
      if (!schoolId) fail(400, 'Select a school');
      await schoolExists(schoolId);
      const name = clean(body.name, 60);
      if (name.length < 2) fail(400, "Enter the teacher's name");
      const login = checkLogin(body.login);
      const password = checkPassword(body.password);
      try {
        const { rows: [t] } = await query(
          'INSERT INTO teachers(login, name, password_hash, school_id) VALUES ($1,$2,$3,$4) RETURNING id, name, login',
          [login, name, hashSecret(password), schoolId]);
        return { teacher: t };
      } catch (e) {
        if (e.code === '23505') fail(409, 'This username is already taken');
        throw e;
      }
    },
  },

  'teacher-update': {
    method: 'POST',
    auth: 'admin',
    async run({ body }) {
      const teacherId = id(body.id);
      if (!teacherId) fail(400, 'Invalid teacher');
      const params = [teacherId];
      const sets = [];
      const add = (col, val) => { params.push(val); sets.push(`${col}=$${params.length}`); };
      if (body.name !== undefined) { const n = clean(body.name, 60); if (n.length < 2) fail(400, "Enter the teacher's name"); add('name', n); }
      if (body.login !== undefined && String(body.login).trim() !== '') add('login', checkLogin(body.login));
      if (body.school_id !== undefined && body.school_id !== null && body.school_id !== '') { const sid = id(body.school_id); if (!sid) fail(400, 'Invalid school'); await schoolExists(sid); add('school_id', sid); }
      if (body.password) { add('password_hash', hashSecret(checkPassword(body.password))); sets.push('fail_count=0', 'locked_until=NULL'); }
      if (!sets.length) fail(400, 'Nothing to update');
      try {
        const { rowCount } = await query(`UPDATE teachers SET ${sets.join(', ')} WHERE id=$1`, params);
        if (!rowCount) fail(404, 'Teacher not found');
      } catch (e) {
        if (e.code === '23505') fail(409, 'This username is already taken');
        throw e;
      }
      return {};
    },
  },

  // Creates the school and teacher if they do not exist yet, then copies the previous app's data under that teacher.
  'legacy-import': {
    method: 'POST',
    auth: 'admin',
    async run({ body }) {
      if (!dbSchema || dbSchema === 'public') fail(409, 'DB_SCHEMA must be set to a separate schema (for example "statista")');
      const school = schoolName(body.school);
      const login = checkLogin(body.login);

      let { rows: [sc] } = await query('SELECT id FROM schools WHERE lower(name)=lower($1)', [school]);
      if (!sc) ({ rows: [sc] } = await query('INSERT INTO schools(name) VALUES ($1) RETURNING id', [school]));

      let { rows: [teacher] } = await query('SELECT id, school_id FROM teachers WHERE lower(login)=lower($1)', [login]);
      if (!teacher) {
        const name = clean(body.name, 60);
        if (name.length < 2) fail(400, "Enter the teacher's name");
        ({ rows: [teacher] } = await query(
          'INSERT INTO teachers(login, name, password_hash, school_id) VALUES ($1,$2,$3,$4) RETURNING id, school_id',
          [login, name, hashSecret(checkPassword(body.password)), sc.id]));
      } else if (teacher.school_id !== sc.id) {
        fail(409, 'This username already belongs to a teacher in another school');
      }

      try {
        return { teacherId: teacher.id, ...(await importLegacyData(teacher.id)) };
      } catch (e) {
        if (e.code === '42P01') fail(404, 'The previous data tables were not found in the public schema');
        throw e;
      }
    },
  },

  // Deleting a teacher also deletes their groups, students, lessons and homework (database cascade).
  'teacher-delete': {
    method: 'POST',
    auth: 'admin',
    async run({ body }) {
      const teacherId = id(body.id);
      if (!teacherId) fail(400, 'Invalid teacher');
      const { rowCount } = await query('DELETE FROM teachers WHERE id=$1', [teacherId]);
      if (!rowCount) fail(404, 'Teacher not found');
      return {};
    },
  },
});
