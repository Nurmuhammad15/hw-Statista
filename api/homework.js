/**
 * /api/homework
 *  Ustoz:    create | update | delete | grade        GET: list, get (barcha topshiriqlar bilan)
 *  O'quvchi: save (qoralama yoki topshirish)          GET: list, get (faqat O'Z guruhi uchun)
 */
import { query, tx } from './_lib/db.js';
import { defineApi, fail, clean, cleanMultiline, int } from './_lib/http.js';
import { award, notifyGroup, notifyStudent } from './_lib/points.js';
import { HW_TYPES, POINTS } from '../shared/band.js';

const ATTACH_URL = /^(https?:\/\/|\/api\/files\?)/i;

function cleanAttachments(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 5).map((a) => ({
    name: clean(a?.name, 120) || 'Fayl',
    url: typeof a?.url === 'string' && ATTACH_URL.test(a.url) ? a.url.slice(0, 500) : '',
    kind: a?.kind === 'audio' ? 'audio' : a?.kind === 'link' ? 'link' : 'file',
  })).filter((a) => a.url);
}

const studentStatus = (s) => (!s ? 'not_started' : s.status === 'in_progress' ? 'in_progress' : s.status);

const mapHw = (h) => ({
  id: h.id, groupId: h.group_id, groupLabel: h.group_section ? `${h.group_name} ${h.group_section}` : h.group_name,
  title: h.title, type: h.type, details: h.details, attachments: h.attachments, dueAt: h.due_at, createdAt: h.created_at,
});
const mapSub = (s) => s && ({
  id: s.id, status: s.status, answerText: s.answer_text, attachments: s.attachments, submittedAt: s.submitted_at,
  score: s.score, band: s.band === null ? null : Number(s.band), feedback: s.feedback, gradedAt: s.graded_at,
});

async function teacherHw(id, teacherId) {
  const { rows: [h] } = await query(
    `SELECT h.*, g.name AS group_name, g.section AS group_section FROM homework h JOIN groups g ON g.id=h.group_id
      WHERE h.id=$1 AND h.teacher_id=$2`, [id, teacherId]);
  if (!h) fail(404, 'Topshiriq topilmadi');
  return h;
}

export default defineApi({
  create: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const groupId = int(body.group_id);
      const { rows: [g] } = await query('SELECT id FROM groups WHERE id=$1 AND teacher_id=$2', [groupId, user.id]);
      if (!g) fail(400, 'Guruhni tanlang');
      const title = clean(body.title, 160);
      if (!title) fail(400, 'Sarlavhani kiriting');
      const type = HW_TYPES.includes(body.type) ? body.type : 'other';
      const due = body.due_at ? new Date(body.due_at) : null;
      if (due && Number.isNaN(due.getTime())) fail(400, "Muddat noto'g'ri");
      const id = await tx(async (db) => {
        const { rows: [h] } = await db.query(
          `INSERT INTO homework(group_id, teacher_id, title, type, details, attachments, due_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
          [g.id, user.id, title, type, cleanMultiline(body.details), JSON.stringify(cleanAttachments(body.attachments)), due]);
        await notifyGroup(db, g.id, 'Yangi uy vazifasi', title, 'homework');
        return h.id;
      });
      return { homework: mapHw(await teacherHw(id, user.id)) };
    },
  },

  update: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const h = await teacherHw(int(body.id), user.id);
      const type = HW_TYPES.includes(body.type) ? body.type : h.type;
      const due = body.due_at === undefined ? h.due_at : body.due_at ? new Date(body.due_at) : null;
      await query(
        `UPDATE homework SET title=$2, type=$3, details=$4, attachments=$5, due_at=$6 WHERE id=$1`,
        [h.id, clean(body.title, 160) || h.title, type,
          body.details === undefined ? h.details : cleanMultiline(body.details),
          JSON.stringify(body.attachments === undefined ? h.attachments : cleanAttachments(body.attachments)), due]);
      return { homework: mapHw(await teacherHw(h.id, user.id)) };
    },
  },

  delete: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const h = await teacherHw(int(body.id), user.id);
      await query('DELETE FROM homework WHERE id=$1', [h.id]);
      return {};
    },
  },

  list: {
    method: 'GET',
    auth: 'user',
    async run({ user, query: q }) {
      if (user.role === 'teacher') {
        const params = [user.id];
        let where = 'h.teacher_id=$1';
        if (int(q.group_id)) { params.push(int(q.group_id)); where += ` AND h.group_id=$${params.length}`; }
        const { rows } = await query(
          `SELECT h.*, g.name AS group_name, g.section AS group_section,
                  (SELECT count(*) FROM submissions s WHERE s.homework_id=h.id AND s.status IN ('submitted','graded'))::int AS submitted,
                  (SELECT count(*) FROM submissions s WHERE s.homework_id=h.id AND s.status='graded')::int AS graded,
                  (SELECT count(*) FROM students st WHERE st.group_id=h.group_id)::int AS total
             FROM homework h JOIN groups g ON g.id=h.group_id WHERE ${where} ORDER BY h.created_at DESC LIMIT 100`, params);
        return { homework: rows.map((h) => ({ ...mapHw(h), submitted: h.submitted, graded: h.graded, total: h.total })) };
      }
      const { rows } = await query(
        `SELECT h.*, g.name AS group_name, g.section AS group_section, s.status AS sub_status, s.score, s.band, s.submitted_at
           FROM homework h JOIN groups g ON g.id=h.group_id
           LEFT JOIN submissions s ON s.homework_id=h.id AND s.student_id=$2
          WHERE h.group_id=$1 ORDER BY h.created_at DESC LIMIT 100`, [user.groupId, user.id]);
      return { homework: rows.map((h) => ({
        ...mapHw(h),
        status: studentStatus(h.sub_status ? { status: h.sub_status } : null),
        score: h.score, submittedAt: h.submitted_at,
      })) };
    },
  },

  get: {
    method: 'GET',
    auth: 'user',
    async run({ user, query: q }) {
      const id = int(q.id);
      if (user.role === 'teacher') {
        const h = await teacherHw(id, user.id);
        const { rows } = await query(
          `SELECT st.id AS student_id, st.name, s.* FROM students st
             LEFT JOIN submissions s ON s.student_id=st.id AND s.homework_id=$1
            WHERE st.group_id=$2 ORDER BY lower(st.name)`, [h.id, h.group_id]);
        return { homework: mapHw(h), roster: rows.map((r) => ({
          studentId: r.student_id, name: r.name, submission: r.id ? mapSub(r) : null,
        })) };
      }
      // O'quvchi faqat o'z guruhining topshirig'ini ko'ra oladi.
      const { rows: [h] } = await query(
        `SELECT h.*, g.name AS group_name, g.section AS group_section FROM homework h JOIN groups g ON g.id=h.group_id
          WHERE h.id=$1 AND h.group_id=$2`, [id, user.groupId]);
      if (!h) fail(404, 'Topshiriq topilmadi');
      const { rows: [s] } = await query('SELECT * FROM submissions WHERE homework_id=$1 AND student_id=$2', [h.id, user.id]);
      return { homework: mapHw(h), submission: mapSub(s) || null };
    },
  },

  save: {
    method: 'POST',
    auth: 'student',
    async run({ user, body }) {
      const { rows: [h] } = await query('SELECT id, title, due_at FROM homework WHERE id=$1 AND group_id=$2', [int(body.homework_id), user.groupId]);
      if (!h) fail(404, 'Topshiriq topilmadi');
      const text = cleanMultiline(body.answer_text, 20000);
      const attachments = cleanAttachments(body.attachments);
      const submit = !!body.submit;
      if (submit && !text && !attachments.length) fail(400, 'Javob yozing yoki fayl biriktiring');

      const { rows: [prev] } = await query('SELECT status FROM submissions WHERE homework_id=$1 AND student_id=$2', [h.id, user.id]);
      if (prev?.status === 'graded') fail(409, 'Bu topshiriq allaqachon baholangan');

      const late = h.due_at && new Date(h.due_at).getTime() < Date.now();
      await tx(async (db) => {
        await db.query(
          `INSERT INTO submissions(homework_id, student_id, status, answer_text, attachments, submitted_at, updated_at)
           VALUES ($1,$2,$3,$4,$5, $6, now())
           ON CONFLICT (homework_id, student_id) DO UPDATE SET
             answer_text=EXCLUDED.answer_text, attachments=EXCLUDED.attachments, updated_at=now(),
             status = CASE WHEN submissions.status='submitted' OR $7 THEN 'submitted' ELSE 'in_progress' END,
             submitted_at = COALESCE(submissions.submitted_at, EXCLUDED.submitted_at)`,
          [h.id, user.id, submit ? 'submitted' : 'in_progress', text, JSON.stringify(attachments), submit ? new Date() : null, submit]);
        if (submit) {
          await award(db, user.id, late ? POINTS.submitLate : POINTS.submitOnTime,
            late ? `Uy vazifasi (kechikib): ${h.title}` : `Uy vazifasi: ${h.title}`, `hw:${h.id}:submit`);
        }
      });
      const { rows: [s] } = await query('SELECT * FROM submissions WHERE homework_id=$1 AND student_id=$2', [h.id, user.id]);
      return { submission: mapSub(s) };
    },
  },

  grade: {
    method: 'POST',
    auth: 'teacher',
    async run({ user, body }) {
      const { rows: [s] } = await query(
        `SELECT s.*, h.title, h.id AS hw_id FROM submissions s JOIN homework h ON h.id=s.homework_id
          WHERE s.id=$1 AND h.teacher_id=$2`, [int(body.submission_id), user.id]);
      if (!s) fail(404, 'Javob topilmadi');
      if (s.status === 'in_progress') fail(409, "O'quvchi hali topshirmagan");
      const score = int(body.score);
      if (score === null || score < 0 || score > 100) fail(400, 'Ball 0 dan 100 gacha bo\'lishi kerak');
      let band = null;
      if (body.band !== undefined && body.band !== null && body.band !== '') {
        band = Number(body.band);
        if (!(band >= 0 && band <= 9) || (band * 2) % 1 !== 0) fail(400, "Band 0–9 oralig'ida, 0.5 qadam bilan");
      }
      await tx(async (db) => {
        await db.query(
          `UPDATE submissions SET status='graded', score=$2, band=$3, feedback=$4, graded_at=now() WHERE id=$1`,
          [s.id, score, band, cleanMultiline(body.feedback, 3000)]);
        await award(db, s.student_id, score, `Baholandi: ${s.title}`, `hw:${s.hw_id}:grade`);
        await notifyStudent(db, s.student_id, 'Uy vazifangiz baholandi', `${s.title} — ${score} ball${band !== null ? `, band ${band}` : ''}`, 'grade');
      });
      return {};
    },
  },
});
