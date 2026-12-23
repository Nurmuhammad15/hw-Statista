/**
 * /api/room — xona ichidagi holat (X-Room-Token bilan).
 *   join | heartbeat | leave | kick | presenter (POST),  participants | info (GET)
 */
import { query } from '../db.js';
import { defineApi, fail, clean } from '../http.js';

const PEER_RE = /^(tr|st)-[a-z0-9-]{4,64}$/;
const STALE = "interval '20 seconds'";

async function activeLesson(room) {
  const { rows: [l] } = await query(
    `SELECT id, title, status, started_at, group_id FROM lessons WHERE id=$1 AND status<>'ended' AND ends_by>now()`, [room.lesson_id]);
  if (!l) fail(404, 'The lesson has ended', { closed: true });
  return l;
}

async function assertNotKicked(room) {
  if (room.role !== 'student') return;
  const { rowCount } = await query('SELECT 1 FROM lesson_kicks WHERE lesson_id=$1 AND student_id=$2', [room.lesson_id, room.uid]);
  if (rowCount) fail(403, 'The teacher removed you from the lesson', { kicked: true });
}

const listParticipants = async (lessonId) => {
  const { rows } = await query(
    `SELECT peer_id, name, user_kind AS role, presenter FROM room_participants
      WHERE lesson_id=$1 AND last_seen > now() - ${STALE} ORDER BY joined_at`, [lessonId]);
  return rows.map((r) => ({ peerId: r.peer_id, name: r.name, role: r.role, presenter: r.presenter }));
};

const teacherOnly = (room) => { if (room.role !== 'teacher') fail(403, 'Teachers only'); };

export default defineApi({
  info: {
    method: 'GET',
    auth: 'room',
    async run({ room }) {
      const l = await activeLesson(room);
      return { lesson: { id: l.id, title: l.title, status: l.status, startedAt: l.started_at }, role: room.role };
    },
  },

  join: {
    method: 'POST',
    auth: 'room',
    async run({ room, body }) {
      await activeLesson(room);
      await assertNotKicked(room);
      const peerId = clean(body.peer_id, 80);
      if (!PEER_RE.test(peerId) || peerId.slice(0, 2) !== (room.role === 'teacher' ? 'tr' : 'st')) fail(400, 'Invalid peer_id');

      // Sahifa yangilanganda eski "arvoh" ishtirokchi qolib ketmasin.
      await query('DELETE FROM room_participants WHERE lesson_id=$1 AND user_kind=$2 AND user_id=$3 AND peer_id<>$4',
        [room.lesson_id, room.role, room.uid, peerId]);
      await query(
        `INSERT INTO room_participants(lesson_id, peer_id, user_kind, user_id, name) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (lesson_id, peer_id) DO UPDATE SET last_seen=now()`,
        [room.lesson_id, peerId, room.role, room.uid, room.name]);
      await query(`DELETE FROM room_participants WHERE lesson_id=$1 AND last_seen < now() - ${STALE}`, [room.lesson_id]);
      return { participants: await listParticipants(room.lesson_id) };
    },
  },

  heartbeat: {
    method: 'POST',
    auth: 'room',
    async run({ room, body }) {
      await activeLesson(room);
      await assertNotKicked(room);
      await query('UPDATE room_participants SET last_seen=now() WHERE lesson_id=$1 AND peer_id=$2 AND user_kind=$3 AND user_id=$4',
        [room.lesson_id, clean(body.peer_id, 80), room.role, room.uid]);
      return {};
    },
  },

  participants: {
    method: 'GET',
    auth: 'room',
    async run({ room }) {
      await activeLesson(room);
      return { participants: await listParticipants(room.lesson_id) };
    },
  },

  leave: {
    method: 'POST',
    auth: 'room',
    async run({ room, body }) {
      await query('DELETE FROM room_participants WHERE lesson_id=$1 AND peer_id=$2 AND user_kind=$3 AND user_id=$4', [room.lesson_id, clean(body.peer_id, 80), room.role, room.uid]);
      if (room.role === 'teacher' && body.end) {
        await query(`UPDATE lessons SET status='ended', ended_at=now(), ends_by=now() WHERE id=$1 AND teacher_id=$2`, [room.lesson_id, room.uid]);
        await query('DELETE FROM room_participants WHERE lesson_id=$1', [room.lesson_id]);
      }
      return {};
    },
  },

  kick: {
    method: 'POST',
    auth: 'room',
    async run({ room, body }) {
      teacherOnly(room);
      const { rows: [p] } = await query(
        `SELECT user_id FROM room_participants WHERE lesson_id=$1 AND peer_id=$2 AND user_kind='student'`,
        [room.lesson_id, clean(body.peer_id, 80)]);
      if (!p) fail(404, 'Student not found');
      await query('INSERT INTO lesson_kicks(lesson_id, student_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [room.lesson_id, p.user_id]);
      await query('DELETE FROM room_participants WHERE lesson_id=$1 AND user_kind=$2 AND user_id=$3', [room.lesson_id, 'student', p.user_id]);
      return {};
    },
  },

  // Ustoz o'quvchiga doskada chizish huquqini beradi / qaytarib oladi.
  presenter: {
    method: 'POST',
    auth: 'room',
    async run({ room, body }) {
      teacherOnly(room);
      const { rowCount } = await query(
        `UPDATE room_participants SET presenter=$3 WHERE lesson_id=$1 AND peer_id=$2 AND user_kind='student'`,
        [room.lesson_id, clean(body.peer_id, 80), !!body.on]);
      if (!rowCount) fail(404, 'Student not found');
      return {};
    },
  },
});
