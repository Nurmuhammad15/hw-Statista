import { SKILLS } from '../../shared/band.js';

/** Ball berish. `ref` bir xil bo'lsa — yangilanadi (qayta baholashda ball ikki marta qo'shilmaydi). */
export async function award(db, studentId, points, reason, ref) {
  await db.query(
    `INSERT INTO point_events(student_id, points, reason, ref) VALUES ($1,$2,$3,$4)
     ON CONFLICT (student_id, ref) DO UPDATE SET points = EXCLUDED.points, reason = EXCLUDED.reason`,
    [studentId, points, reason, ref],
  );
}

/** Guruhdagi barcha o'quvchilarga (yoki berilgan ro'yxatga) bildirishnoma. */
export async function notifyGroup(db, groupId, title, body = '', kind = 'info') {
  await db.query(
    `INSERT INTO notifications(student_id, kind, title, body)
     SELECT id, $2, $3, $4 FROM students WHERE group_id=$1`,
    [groupId, kind, title, body],
  );
}
export async function notifyStudent(db, studentId, title, body = '', kind = 'info') {
  await db.query(
    `INSERT INTO notifications(student_id, kind, title, body) VALUES ($1,$2,$3,$4)`,
    [studentId, kind, title, body],
  );
}

export const isSkill = (s) => SKILLS.includes(s);
