/**
 * WebRTC signalizatsiya relay (short polling).
 *   POST ?action=send   { from, to, type, data }
 *   GET  ?action=poll   &peer_id=..&since=..
 * Xabar yuboruvchi / oluvchi faqat shu darsning ro'yxatdan o'tgan ishtirokchisi bo'la oladi.
 */
import { query } from '../db.js';
import { defineApi, fail } from '../http.js';

const TYPES = ['offer', 'answer', 'candidate', 'bye', 'data'];
const FRESH = "interval '20 seconds'";

const member = async (room, peerId) => (await query(
  `SELECT presenter FROM room_participants WHERE lesson_id=$1 AND peer_id=$2 AND user_kind=$3 AND user_id=$4`,
  [room.lesson_id, peerId, room.role, room.uid])).rows[0];

// Chat va holatni hamma yuboradi; doska va ko'rinishni faqat ustoz yoki ruxsat berilgan o'quvchi.
function assertAllowed(room, me, data) {
  let list;
  try { list = JSON.parse(data); } catch { fail(400, 'Invalid data'); }
  const types = room.role === 'teacher' ? ['chat', 'state', 'view', 'wb'] : me.presenter ? ['chat', 'state', 'wb'] : ['chat', 'state'];
  if (!Array.isArray(list) || !list.every((m) => types.includes(m?.t))) fail(403, 'Not allowed');
  if (room.role === 'student' && !me.presenter && data.length > 10000) fail(413, 'Message is too large');
}

export default defineApi({
  send: {
    method: 'POST',
    auth: 'room',
    async run({ room, body }) {
      const from = String(body.from || '').slice(0, 80);
      const to = String(body.to || '').slice(0, 80);
      const type = String(body.type || '');
      const max = type === 'data' ? 3_000_000 : 20000;
      const data = typeof body.data === 'string' ? body.data : '';
      if (!from || !to || !TYPES.includes(type)) fail(400, 'Invalid data');
      if (data.length > max) fail(413, 'Message is too large');
      const me = await member(room, from);
      if (!me) fail(403, 'Not allowed');
      if (type === 'data') assertAllowed(room, me, data);
      // to='*' — xonadagi boshqa hammaga.
      const { rowCount } = await query(
        `INSERT INTO signals(lesson_id, from_peer, to_peer, type, data)
         SELECT $1::text, $2::text, peer_id, $4::text, $5::text FROM room_participants
          WHERE lesson_id=$1::text AND peer_id<>$2::text AND ($3::text='*' OR peer_id=$3::text) AND last_seen > now() - ${FRESH}`,
        [room.lesson_id, from, to, type, data]);
      if (Math.random() < 0.05) query(`DELETE FROM signals WHERE created_at < now() - interval '10 minutes'`).catch(() => {});
      return { delivered: rowCount > 0 };
    },
  },

  poll: {
    method: 'GET',
    auth: 'room',
    async run({ room, query: q }) {
      const peerId = String(q.peer_id || '').slice(0, 80);
      if (!(await member(room, peerId))) fail(403, 'Not allowed');
      // O'qilgan xabar darhol o'chiriladi: hech narsa o'tkazib yuborilmaydi.
      const { rows } = await query(
        `DELETE FROM signals WHERE id IN (SELECT id FROM signals WHERE lesson_id=$1 AND to_peer=$2 ORDER BY id LIMIT 20)
         RETURNING id, from_peer, type, data`, [room.lesson_id, peerId]);
      rows.sort((a, b) => Number(a.id) - Number(b.id));
      return { messages: rows.map((r) => ({ id: Number(r.id), from: r.from_peer, type: r.type, data: r.data })) };
    },
  },
});
