/**
 * /api/files — kichik fayllar (audio javob, rasm, PDF) bazada saqlanadi (<= 2.5 MB).
 *   POST ?action=upload  { name, mime, data(base64) }
 *   GET  ?action=get     &id=..   (faylni faqat egasi / shu guruh a'zolari / guruh ustozi ko'ra oladi)
 * Katta fayllar kerak bo'lsa Vercel Blob yoki S3 ga o'tish mumkin (README'ga qarang).
 */
import { query } from '../db.js';
import { defineApi, fail, clean } from '../http.js';
import { randomId } from '../auth-core.js';

const MAX = 2.5 * 1024 * 1024;
const FILE_ID = /^[A-Za-z0-9_-]{8,64}$/;
/** The first bytes of the file must match the declared type (a client-declared MIME type alone is not trusted). */
function looksLike(mime, b) {
  const m = mime.split(';')[0].toLowerCase();
  const ascii = (from, to) => b.subarray(from, to).toString('latin1');
  if (m === 'image/png') return b[0] === 0x89 && ascii(1, 4) === 'PNG';
  if (m === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (m === 'image/gif') return ascii(0, 4) === 'GIF8';
  if (m === 'image/webp') return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
  if (m === 'application/pdf') return ascii(0, 5) === '%PDF-';
  if (m === 'audio/wav') return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE';
  if (m === 'audio/ogg') return ascii(0, 4) === 'OggS';
  if (m === 'audio/webm') return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  if (m === 'audio/mpeg') return ascii(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
  if (m === 'audio/mp4' || m === 'audio/x-m4a') return ascii(4, 8) === 'ftyp';
  return false;
}

const MIME_OK = /^(audio\/(webm|ogg|mpeg|mp4|wav|x-m4a)|image\/(png|jpeg|webp|gif)|application\/pdf)(;.*)?$/i;

async function studentCanReadTeacherFile(user, file) {
  const url = `/api/files?action=get&id=${file.id}`;
  const inHomework = (await query(
    `SELECT 1 FROM homework h
       CROSS JOIN LATERAL jsonb_array_elements(COALESCE(h.attachments, '[]'::jsonb)) a
      WHERE h.group_id=$1 AND a->>'url'=$2 LIMIT 1`,
    [user.groupId, url],
  )).rows.length > 0;
  if (inHomework) return true;
  const inChat = (await query(
    'SELECT 1 FROM chat_messages WHERE $1 = ANY(file_ids) AND group_id=$2 AND (student_id IS NULL OR student_id=$3) LIMIT 1',
    [file.id, user.groupId, user.id],
  )).rows.length > 0;
  return inChat;
}

export default defineApi({
  upload: {
    method: 'POST',
    auth: 'user',
    async run({ user, body }) {
      if (user.role === 'admin') fail(403, 'Not allowed');
      const mime = String(body.mime || '');
      if (!MIME_OK.test(mime)) fail(400, 'This file type is not supported (audio, image or PDF)');
      const raw = String(body.data || '');
      if (raw.length > Math.ceil(MAX * 4 / 3) + 16) fail(413, 'File is too large (max 2.5 MB)');
      const buf = Buffer.from(raw, 'base64');
      if (!buf.length) fail(400, 'The file is empty');
      if (buf.length > MAX) fail(413, 'File is too large (max 2.5 MB)');
      if (!looksLike(mime, buf)) fail(400, 'The file content does not match its type');
      const { rows: [{ n }] } = await query(
        `SELECT count(*)::int AS n FROM files WHERE owner_kind=$1 AND owner_id=$2 AND created_at > now() - interval '1 hour'`, [user.role, user.id]);
      if (n >= 40) fail(429, 'Upload limit reached. Please try again later.');
      const fileId = randomId();
      const groupId = user.role === 'student' ? user.groupId : null;
      await query(
        `INSERT INTO files(id, group_id, owner_kind, owner_id, name, mime, size, data) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [fileId, groupId, user.role, user.id, clean(body.name, 120) || 'file', mime.split(';')[0], buf.length, buf]);
      return { file: { id: fileId, url: `/api/files?action=get&id=${fileId}`, name: clean(body.name, 120) || 'file', size: buf.length } };
    },
  },

  get: {
    method: 'GET',
    async run({ req, res, query: q }) {
      // The session token is accepted only in the Authorization header (never in the URL, where it would leak into logs).
      const { authenticate } = await import('../auth.js');
      const fakeReq = { headers: { authorization: req.headers.authorization || '' }, query: {} };
      const who = await authenticate(fakeReq, 'user');
      if (!who) fail(401, 'Sign-in required');
      const fileId = String(q.id || '');
      if (!FILE_ID.test(fileId)) fail(404, 'File not found');
      const { rows: [f] } = await query(
        `SELECT f.*, g.teacher_id FROM files f LEFT JOIN groups g ON g.id=f.group_id WHERE f.id=$1`, [fileId]);
      if (!f) fail(404, 'File not found');
      const u = who.user;
      const allowed = (f.owner_kind === u.role && f.owner_id === u.id)
        || (u.role === 'teacher' && f.teacher_id === u.id)
        || (u.role === 'teacher' && f.owner_kind === 'teacher' && f.owner_id === u.id)
        || (u.role === 'student' && f.owner_kind === 'teacher' && f.owner_id === u.teacherId
          && await studentCanReadTeacherFile(u, f));
      // Chatda yuborilgan fayl: o'sha chatni ko'ra oladigan o'quvchiga ham ochiq.
      const inChat = !allowed && u.role === 'student' && (await query(
        'SELECT 1 FROM chat_messages WHERE $1 = ANY(file_ids) AND group_id=$2 AND (student_id IS NULL OR student_id=$3) LIMIT 1', [f.id, u.groupId, u.id])).rows.length > 0;
      if (!allowed && !inChat) fail(404, 'File not found');
      res.setHeader('Content-Type', f.mime);
      res.setHeader('Content-Length', f.size);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
      res.statusCode = 200;
      res.end(f.data);
      return undefined;
    },
  },
});
