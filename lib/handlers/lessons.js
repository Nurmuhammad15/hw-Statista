/**
 * /api/lessons
 *  Ustoz:    POST create | end | cancel      GET list
 *  O'quvchi: GET mine                         (faqat O'Z guruhining darslari — guruh bazadan olinadi)
 *  Ikkalasi: POST enter                       (xona tokeni; o'quvchi uchun guruh a'zoligi tekshiriladi)
 */
import { fmtDateTime } from '../../src/lib/format.js';
import { query, tx } from '../db.js';
import { defineApi, fail, clean, int, id } from '../http.js';
import { signRoomToken } from '../auth.js';
import { hashSecret, verifySecret, randomId } from '../auth-core.js';
import { award, notifyGroup } from '../points.js';
import { POINTS } from '../../shared/band.js';

const DURATIONS = [30, 45, 60, 90, 120];
const GRACE_MS = 2 * 3600e3; // reja vaqtidan keyin xona yana 2 soat ochiq turadi

const SELECT = `
  SELECT l.*, g.name AS group_name, g.section AS group_section, t.name AS teacher_name,
         (l.status <> 'ended' AND l.ends_by > now()) AS active,
         (SELECT count(*) FROM room_participants p WHERE p.lesson_id=l.id AND p.last_seen > now() - interval '20 seconds')::int AS participants
    FROM lessons l JOIN groups g ON g.id=l.group_id JOIN teachers t ON t.id=l.teacher_id`;

const mapLesson = (l) => ({
  id: l.id,
  title: l.title,
  groupId: l.group_id,
  groupName: l.group_name,
  groupSection: l.group_section,
  groupLabel: l.group_section ? `${l.group_name} ${l.group_section}` : l.group_name,
  teacherName: l.teacher_name,
  scheduledAt: l.scheduled_at,
  durationMin: l.duration_min,
  status: l.active ? l.status : 'ended',
  hasPassword: !!l.pass_hash,
  startedAt: l.started_at,
  endsBy: l.ends_by,
  participants: l.participants,
});

export default defineApi({
  create: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      // Faqat ustoz va faqat O'Z guruhlaridan biri uchun.
      const groupId = id(body.group_id);
      if (!groupId) fail(400, 'Select which group the lesson is for');
      const { rows: [g] } = await query('SELECT id, name, section FROM groups WHERE id=$1 AND teacher_id=$2', [groupId, user.id]);
      if (!g) fail(404, 'Group not found');

      const { rows: [{ n }] } = await query(
        `SELECT count(*)::int AS n FROM lessons WHERE teacher_id=$1 AND created_at > now() - interval '1 hour'`, [user.id]);
      if (n >= 30) fail(429, 'Too many lessons created. Please try again later');

      const title = clean(body.title, 120) || 'Online lesson';
      const duration = DURATIONS.includes(int(body.duration_min)) ? int(body.duration_min) : 60;
      const when = body.scheduled_at ? new Date(body.scheduled_at) : new Date();
      if (Number.isNaN(when.getTime())) fail(400, 'Invalid date');
      if (when.getTime() < Date.now() - 24 * 3600e3) fail(400, 'You cannot create a lesson for a past date');
      const password = String(body.password || '');
      if (password && (password.length < 4 || password.length > 64)) fail(400, 'Password must be 4–64 characters');

      const endsBy = new Date(Math.max(when.getTime(), Date.now()) + duration * 60e3 + GRACE_MS);
      const id = randomId();
      await tx(async (db) => {
        await db.query(
          `INSERT INTO lessons(id, group_id, teacher_id, title, scheduled_at, duration_min, pass_hash, ends_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [id, g.id, user.id, title, when, duration, password ? hashSecret(password) : null, endsBy]);
        await notifyGroup(db, g.id, 'New online lesson', `${title} — ${fmtDateTime(when)}`, 'lesson');
      });
      const { rows: [l] } = await query(`${SELECT} WHERE l.id=$1`, [id]);
      return { lesson: mapLesson(l) };
    },
  },

  list: {
    method: 'GET',
    auth: 'teacher',
    async run({ user, query: q }) {
      const params = [user.id];
      let where = 'l.teacher_id=$1';
      const groupId = id(q.group_id);
      if (q.group_id !== undefined && q.group_id !== '' && !groupId) fail(400, 'Invalid group');
      if (groupId) { params.push(groupId); where += ` AND l.group_id=$${params.length}`; }
      if (q.scope === 'past') where += " AND NOT (l.status <> 'ended' AND l.ends_by > now())";
      else if (q.scope !== 'all') where += " AND (l.status <> 'ended' AND l.ends_by > now())";
      const { rows } = await query(
        `${SELECT} WHERE ${where} ORDER BY ${q.scope === 'past' ? '' : "(l.status='live') DESC, "}l.scheduled_at ${q.scope === 'past' ? 'DESC' : 'ASC'} LIMIT 100`, params);
      return { lessons: rows.map(mapLesson) };
    },
  },

  mine: {
    method: 'GET',
    auth: 'student',
    async run({ user }) {
      // group_id so'rovdan EMAS, autentifikatsiya qilingan o'quvchining bazadagi guruhidan olinadi.
      const { rows } = await query(
        `${SELECT} WHERE l.group_id=$1 AND l.status <> 'ended' AND l.ends_by > now()
          ORDER BY (l.status='live') DESC, l.scheduled_at ASC LIMIT 50`, [user.groupId]);
      return { lessons: rows.map(mapLesson) };
    },
  },

  enter: {
    method: 'POST',
    auth: 'user',
    async run({ user, body }) {
      const { rows: [l] } = await query(`${SELECT} WHERE l.id=$1`, [String(body.lesson_id || '')]);
      const isTeacher = user.role === 'teacher';
      // Begona guruh / begona ustoz uchun dars "mavjud emas" deb javob beriladi.
      if (!l || (isTeacher ? l.teacher_id !== user.id : l.group_id !== user.groupId)) fail(404, 'Lesson not found');
      if (!l.active) fail(410, 'The lesson has ended');

      if (isTeacher) {
        if (l.status !== 'live') {
          // Dars boshlangach: davomiylik + 10 daqiqa o'tib avtomatik tugaydi.
          const { rows: [u] } = await query(
            `UPDATE lessons SET status='live', started_at=COALESCE(started_at, now()),
               ends_by = now() + (duration_min + 10) * interval '1 minute' WHERE id=$1 RETURNING started_at, ends_by`, [l.id]);
          Object.assign(l, u);
          l.status = 'live';
        }
      } else {
        if (l.status !== 'live') fail(409, 'The lesson has not started yet. You can join once the teacher starts it.', { startsAt: l.scheduled_at });
        const { rowCount: kicked } = await query('SELECT 1 FROM lesson_kicks WHERE lesson_id=$1 AND student_id=$2', [l.id, user.id]);
        if (kicked) fail(403, 'The teacher removed you from this lesson');

        if (l.pass_hash) {
          const { rows: [lk] } = await query('SELECT locked_until > now() AS locked FROM lessons WHERE id=$1', [l.id]);
          if (lk.locked) fail(429, 'Too many attempts. Try again in 5 minutes', { needPassword: true });
          if (!body.password) fail(401, 'Enter the lesson password', { needPassword: true });
          if (!verifySecret(String(body.password).slice(0, 64), l.pass_hash)) {
            await query(
              `UPDATE lessons SET pass_fails = CASE WHEN pass_fails >= 9 THEN 0 ELSE pass_fails + 1 END,
                 locked_until = CASE WHEN pass_fails >= 9 THEN now() + interval '5 minutes' ELSE locked_until END
               WHERE id=$1`, [l.id]);
            fail(401, 'Incorrect password', { needPassword: true });
          }
        }
        await tx(async (db) => {
          const r = await db.query(
            'INSERT INTO attendance(lesson_id, student_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [l.id, user.id]);
          if (r.rowCount) await award(db, user.id, POINTS.attendance, 'Attended a lesson', `att:${l.id}`);
        });
      }

      const room = signRoomToken({ lesson: l, role: user.role, uid: user.id, name: user.name });
      return { room, role: user.role, name: user.name, lesson: mapLesson(l) };
    },
  },

  end: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const { rowCount } = await query(
        `UPDATE lessons SET status='ended', ended_at=now(), ends_by=now() WHERE id=$1 AND teacher_id=$2`,
        [String(body.lesson_id || ''), user.id]);
      if (!rowCount) fail(404, 'Lesson not found');
      await query('DELETE FROM room_participants WHERE lesson_id=$1', [String(body.lesson_id)]);
      return {};
    },
  },

  cancel: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const { rowCount } = await query(
        `DELETE FROM lessons WHERE id=$1 AND teacher_id=$2 AND status='scheduled'`, [String(body.lesson_id || ''), user.id]);
      if (!rowCount) fail(404, 'Lesson not found or already started');
      return {};
    },
  },
});
