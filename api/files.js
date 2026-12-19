/**
 * /api/files — kichik fayllar (audio javob, rasm, PDF) bazada saqlanadi (<= 2.5 MB).
 *   POST ?action=upload  { name, mime, data(base64) }
 *   GET  ?action=get     &id=..   (faylni faqat egasi / shu guruh a'zolari / guruh ustozi ko'ra oladi)
 * Katta fayllar kerak bo'lsa Vercel Blob yoki S3 ga o'tish mumkin (README'ga qarang).
 */
import { query } from './_lib/db.js';
import { defineApi, fail, clean } from './_lib/http.js';
import { randomId } from './_lib/auth-core.js';

const MAX = 2.5 * 1024 * 1024;
const MIME_OK = /^(audio\/(webm|ogg|mpeg|mp4|wav|x-m4a)|image\/(png|jpeg|webp|gif)|application\/pdf)(;.*)?$/i;

export default defineApi({
  upload: {
    method: 'POST',
    auth: 'user',
    async run({ user, body }) {
      const mime = String(body.mime || '');
      if (!MIME_OK.test(mime)) fail(400, 'This file type is not supported (audio, image or PDF)');
      const buf = Buffer.from(String(body.data || ''), 'base64');
      if (!buf.length) fail(400, 'The file is empty');
      if (buf.length > MAX) fail(413, 'File is too large (max 2.5 MB)');
      const id = randomId();
      const groupId = user.role === 'student' ? user.groupId : null;
      await query(
        `INSERT INTO files(id, group_id, owner_kind, owner_id, name, mime, size, data) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, groupId, user.role, user.id, clean(body.name, 120) || 'fayl', mime.split(';')[0], buf.length, buf]);
      return { file: { id, url: `/api/files?action=get&id=${id}`, name: clean(body.name, 120) || 'fayl', size: buf.length } };
    },
  },

  get: {
    method: 'GET',
    async run({ req, res, query: q }) {
      // <audio>/<a> teglari header yubora olmagani uchun token ?t= orqali ham qabul qilinadi.
      const { authenticate } = await import('./_lib/auth.js');
      const fakeReq = { headers: { authorization: req.headers.authorization || `Bearer ${q.t || ''}` }, query: {} };
      const who = await authenticate(fakeReq, 'user');
      if (!who) fail(401, 'Sign-in required');
      const { rows: [f] } = await query(
        `SELECT f.*, g.teacher_id FROM files f LEFT JOIN groups g ON g.id=f.group_id WHERE f.id=$1`, [String(q.id || '')]);
      if (!f) fail(404, 'File not found');
      const u = who.user;
      const allowed = (f.owner_kind === u.role && f.owner_id === u.id)
        || (u.role === 'teacher' && f.teacher_id === u.id)
        || (u.role === 'teacher' && f.owner_kind === 'teacher' && f.owner_id === u.id)
        || (u.role === 'student' && f.owner_kind === 'teacher' && f.owner_id === u.teacherId);
      if (!allowed) fail(404, 'File not found');
      res.setHeader('Content-Type', f.mime);
      res.setHeader('Content-Length', f.size);
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.statusCode = 200;
      res.end(f.data);
      return undefined;
    },
  },
});
