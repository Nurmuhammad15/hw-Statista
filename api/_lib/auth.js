import { query } from './db.js';
import { signToken, verifyToken } from './auth-core.js';

export const TEACHER_TTL = 7 * 24 * 3600e3;
export const STUDENT_TTL = 60 * 24 * 3600e3;

export const signSession = (user) =>
  signToken({ typ: 'session', role: user.role, sub: user.id }, user.role === 'teacher' ? TEACHER_TTL : STUDENT_TTL);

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
    const room = verifyToken(req.headers['x-room-token'] || req.query?.room_token, 'room');
    return room ? { room } : null;
  }
  const p = verifyToken(bearer(req), 'session');
  if (!p) return null;
  if (p.role === 'teacher' && (mode === 'teacher' || mode === 'user')) {
    const { rows: [t] } = await query('SELECT id, login, name FROM teachers WHERE id=$1', [p.sub]);
    return t ? { user: { role: 'teacher', id: t.id, name: t.name, login: t.login } } : null;
  }
  if (p.role === 'student' && (mode === 'student' || mode === 'user')) {
    const { rows: [s] } = await query(
      `SELECT s.id, s.name, s.group_id, s.target_band, g.name AS group_name, g.section AS group_section, g.teacher_id
         FROM students s JOIN groups g ON g.id = s.group_id WHERE s.id=$1`, [p.sub]);
    if (!s) return null;
    return { user: {
      role: 'student', id: s.id, name: s.name, groupId: s.group_id, teacherId: s.teacher_id,
      groupName: s.group_name, groupSection: s.group_section, targetBand: Number(s.target_band),
    } };
  }
  return null;
}
