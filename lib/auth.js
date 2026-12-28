import { query } from './db.js';
import { signToken, verifyToken, sha256 } from './auth-core.js';
import { adminConfig, ipAllowed } from './admin-config.js';
import { ipOf } from './ip.js';

export const TEACHER_TTL = 30 * 24 * 3600e3;
export const STUDENT_TTL = 30 * 24 * 3600e3;
export const ADMIN_TTL = 4 * 3600e3;

/** Fingerprint of a password hash: when the password changes, every older session stops working. */
export const pvOf = (passwordHash) => sha256(passwordHash || '').slice(0, 12);

export const signSession = (user, extra = {}) =>
  signToken({ typ: 'session', role: user.role, sub: user.id, ...extra }, user.role === 'admin' ? ADMIN_TTL : user.role === 'teacher' ? TEACHER_TTL : STUDENT_TTL);

/** Xona tokeni: faqat bitta dars uchun, dars tugash vaqtigacha amal qiladi. */
export function signRoomToken({ lesson, role, uid, name }) {
  const ttl = Math.min(Math.max(new Date(lesson.ends_by).getTime() - Date.now(), 60_000), 12 * 3600e3);
  return signToken({ typ: 'room', lesson_id: lesson.id, group_id: lesson.group_id, role, uid, name }, ttl);
}

const bearer = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
};

/**
 * So'rovni autentifikatsiya qiladi. Foydalanuvchi har safar bazadan olinadi,
 * shuning uchun o'chirilgan o'quvchi yoki boshqa guruhga o'tkazilgan o'quvchi
 * darhol yangi huquqlar bilan ishlaydi (guruh tokendan EMAS, bazadan olinadi).
 */
export async function authenticate(req, mode) {
  if (mode === 'room') {
    // Room tokens are accepted only in the X-Room-Token header so they never leak into URLs or logs.
    const room = verifyToken(req.headers['x-room-token'], 'room');
    return room ? { room } : null;
  }
  const p = verifyToken(bearer(req), 'session');
  if (!p) return null;
  if (p.role === 'admin' && (mode === 'admin' || mode === 'user')) {
    const cfg = adminConfig();
    if (!cfg.configured || p.fp !== cfg.fp || !ipAllowed(cfg, ipOf(req))) return null;
    return { user: { role: 'admin', id: 0, name: cfg.name, login: cfg.login } };
  }
  if (p.role === 'teacher' && (mode === 'teacher' || mode === 'user')) {
    const { rows: [t] } = await query('SELECT id, login, name, password_hash FROM teachers WHERE id=$1', [p.sub]);
    if (t && p.pv !== pvOf(t.password_hash)) return null;
    return t ? { user: { role: 'teacher', id: t.id, name: t.name, login: t.login } } : null;
  }
  if (p.role === 'student' && (mode === 'student' || mode === 'user')) {
    const { rows: [s] } = await query(
      `SELECT s.id, s.name, s.group_id, s.target_band, s.password_hash, g.name AS group_name, g.section AS group_section, g.teacher_id
         FROM students s JOIN groups g ON g.id = s.group_id WHERE s.id=$1`, [p.sub]);
    if (!s || p.pv !== pvOf(s.password_hash)) return null;
    return { user: {
      role: 'student', id: s.id, name: s.name, groupId: s.group_id, teacherId: s.teacher_id,
      groupName: s.group_name, groupSection: s.group_section, targetBand: Number(s.target_band),
    } };
  }
  return null;
}
