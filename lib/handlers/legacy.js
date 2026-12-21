import { query } from '../db.js';
import { defineApi, fail, int } from '../http.js';

export default defineApi({
  group: {
    method: 'GET',
    auth: 'teacher',
    async run({ user, query: q }) {
      const groupId = int(q.group_id);
      if (!groupId) fail(400, 'Select a group');
      const { rowCount } = await query(
        'SELECT 1 FROM groups WHERE id=$1 AND teacher_id=$2', [groupId, user.id]);
      if (!rowCount) fail(404, 'Group not found');

      const [{ rows: attendance }, { rows: submissions }] = await Promise.all([
        query(
          `SELECT day, records FROM legacy_attendance
            WHERE teacher_id=$1 AND group_id=$2 ORDER BY day DESC, id DESC`,
          [user.id, groupId]),
        query(
          `SELECT student_name, stage, lesson, hw, data, legacy_ts
             FROM legacy_submissions WHERE teacher_id=$1 AND group_id=$2
            ORDER BY legacy_ts DESC NULLS LAST, id DESC`,
          [user.id, groupId]),
      ]);
      return { attendance, submissions };
    },
  },
});
