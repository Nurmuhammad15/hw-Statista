/** /api/chat — guruh chati va o'quvchi-ustoz shaxsiy yozishmasi (student_id NULL = guruh chati). */
import { query } from '../db.js';
import { defineApi, fail, clean, id, httpsUrl, fileIdFromUrl } from '../http.js';

async function access(user, groupId, studentId) {
  if (user.role === 'student') {
    if (groupId === user.groupId && (studentId === null || studentId === user.id)) return;
  } else if (user.role === 'teacher') {
    const { rows } = await query(
      `SELECT 1 FROM groups g WHERE g.id=$1 AND g.teacher_id=$2 AND ($3::int IS NULL OR EXISTS(SELECT 1 FROM students WHERE id=$3 AND group_id=g.id))`,
      [groupId, user.id, studentId]);
    if (rows.length) return;
  }
  fail(403, 'Not allowed');
}
const target = (src) => {
  const gid = id(src.group_id);
  if (!gid) fail(400, 'Invalid chat');
  if (src.student_id === undefined || src.student_id === null || src.student_id === '') return [gid, null];
  const sid = id(src.student_id);
  if (!sid) fail(400, 'Invalid chat');
  return [gid, sid];
};

export default defineApi({
  threads: {
    method: 'GET',
    auth: 'user',
    async run({ user }) {
      if (user.role === 'admin') fail(403, 'Not allowed');
      const teacher = user.role === 'teacher';
      const { rows: groups } = await query(
        `SELECT g.id, g.name, g.section, t.name AS teacher FROM groups g JOIN teachers t ON t.id=g.teacher_id WHERE ${teacher ? 'g.teacher_id' : 'g.id'}=$1 ORDER BY g.name`,
        [teacher ? user.id : user.groupId]);
      const ids = groups.map((g) => g.id);
      const { rows: students } = teacher ? await query('SELECT id, name, group_id FROM students WHERE group_id = ANY($1) ORDER BY name', [ids]) : { rows: [] };
      const { rows: last } = await query(
        `SELECT DISTINCT ON (group_id, student_id) group_id, student_id, body, created_at FROM chat_messages
          WHERE group_id = ANY($1) AND ($2::int IS NULL OR student_id IS NULL OR student_id=$2) ORDER BY group_id, student_id, id DESC`,
        [ids, teacher ? null : user.id]);
      const make = (group_id, student_id, title, sub) => {
        const m = last.find((x) => x.group_id === group_id && x.student_id === student_id);
        return { group_id, student_id, title, sub, preview: m ? m.body || 'Attachment' : '', at: m?.created_at || null };
      };
      const label = (g) => [g.name, g.section].filter(Boolean).join(' ');
      const list = groups.flatMap((g) => [
        make(g.id, null, label(g), 'Group chat'),
        ...(teacher
          ? students.filter((s) => s.group_id === g.id).map((s) => make(g.id, s.id, s.name, label(g)))
          : [make(g.id, user.id, g.teacher, 'Your teacher')]),
      ]);
      return { threads: list.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0)) };
    },
  },

  list: {
    method: 'GET',
    auth: 'user',
    async run({ user, query: q }) {
      const [gid, sid] = target(q);
      await access(user, gid, sid);
      const { rows } = await query(
        `SELECT m.*, CASE WHEN m.sender_role='teacher' THEN (SELECT name FROM teachers WHERE id=m.sender_id)
                          ELSE (SELECT name FROM students WHERE id=m.sender_id) END AS name
           FROM chat_messages m WHERE group_id=$1 AND student_id IS NOT DISTINCT FROM $2::int ORDER BY m.id DESC LIMIT 100`, [gid, sid]);
      return {
        messages: rows.reverse().map((m) => ({
          id: m.id, body: m.body, attachments: m.attachments, at: m.created_at, name: m.name || 'Deleted user',
          teacher: m.sender_role === 'teacher', mine: m.sender_role === user.role && m.sender_id === user.id,
        })),
      };
    },
  },

  send: {
    method: 'POST',
    auth: 'user',
    async run({ user, body }) {
      const [gid, sid] = target(body);
      await access(user, gid, sid);
      const text = clean(body.body, 2000);
      const files = [];
      const attachments = [];
      for (const a of (Array.isArray(body.attachments) ? body.attachments : []).slice(0, 5)) {
        const fileId = fileIdFromUrl(a?.url);
        if (!fileId) {
          const link = a?.kind === 'link' ? httpsUrl(a.url) : '';
          if (link) attachments.push({ url: link, name: clean(a.name, 60) || 'link', kind: 'link' });
          continue;
        }
        // Faqat o'zi yuklagan faylni yuborish mumkin.
        const { rows } = await query('SELECT 1 FROM files WHERE id=$1 AND owner_kind=$2 AND owner_id=$3', [fileId, user.role, user.id]);
        if (!rows.length) fail(403, 'Not allowed');
        files.push(fileId);
        attachments.push({ url: `/api/files?action=get&id=${fileId}`, name: clean(a.name, 120) || 'file', kind: a.kind === 'audio' ? 'audio' : 'file' });
      }
      if (!text && !attachments.length) fail(400, 'The message is empty');
      const { rows: [{ n }] } = await query(
        `SELECT count(*)::int AS n FROM chat_messages WHERE sender_role=$1 AND sender_id=$2 AND created_at > now() - interval '1 minute'`, [user.role, user.id]);
      if (n >= 30) fail(429, 'You are sending messages too fast');
      await query(
        `INSERT INTO chat_messages(group_id, student_id, sender_role, sender_id, body, attachments, file_ids) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [gid, sid, user.role, user.id, text, JSON.stringify(attachments), files]);
      return { ok: true };
    },
  },
});
