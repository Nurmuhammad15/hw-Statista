/**
 * WebRTC signalizatsiya relay (short polling).
 *   POST ?action=send   { from, to, type, data }
 *   GET  ?action=poll   &peer_id=..&since=..
 * Xabar yuboruvchi / oluvchi faqat shu darsning ro'yxatdan o'tgan ishtirokchisi bo'la oladi.
 */
import { query } from './_lib/db.js';
import { defineApi, fail, int } from './_lib/http.js';

const TYPES = ['offer', 'answer', 'candidate', 'bye'];

const owns = async (room, peerId) => {
  const { rowCount } = await query(
    `SELECT 1 FROM room_participants WHERE lesson_id=$1 AND peer_id=$2 AND user_kind=$3 AND user_id=$4`,
    [room.lesson_id, peerId, room.role, room.uid]);
  return rowCount > 0;
};

export default defineApi({
  send: {
    method: 'POST',
    auth: 'room',
    async run({ room, body }) {
      const from = String(body.from || '').slice(0, 80);
      const to = String(body.to || '').slice(0, 80);
      const type = String(body.type || '');
      const data = typeof body.data === 'string' ? body.data.slice(0, 20000) : '';
      if (!from || !to || !TYPES.includes(type)) fail(400, "Ma'lumot noto'g'ri");
      if (!(await owns(room, from))) fail(403, 'Ruxsat yo\'q');
      const { rowCount } = await query('SELECT 1 FROM room_participants WHERE lesson_id=$1 AND peer_id=$2', [room.lesson_id, to]);
      if (!rowCount) return { delivered: false };
      await query('INSERT INTO signals(lesson_id, from_peer, to_peer, type, data) VALUES ($1,$2,$3,$4,$5)',
        [room.lesson_id, from, to, type, data]);
      if (Math.random() < 0.05) query(`DELETE FROM signals WHERE created_at < now() - interval '10 minutes'`).catch(() => {});
      return { delivered: true };
    },
  },

  poll: {
    method: 'GET',
    auth: 'room',
    async run({ room, query: q }) {
      const peerId = String(q.peer_id || '').slice(0, 80);
      if (!(await owns(room, peerId))) fail(403, "Ruxsat yo'q");
      const { rows } = await query(
        `SELECT id, from_peer, type, data FROM signals WHERE lesson_id=$1 AND to_peer=$2 AND id > $3 ORDER BY id LIMIT 200`,
        [room.lesson_id, peerId, int(q.since, 0)]);
      return { messages: rows.map((r) => ({ id: Number(r.id), from: r.from_peer, type: r.type, data: r.data })) };
    },
  },
});
