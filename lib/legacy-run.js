import { query, tx } from './db.js';
import { randomCode } from './auth-core.js';
import { collectLegacyGroups, legacyGroupKey, legacySourceHash } from './legacy-import.js';

/**
 * Copies the previous app's groups, students, attendance and submissions (read from the `public` schema, never
 * modified) under the given teacher. Repeatable: rows that were already copied are skipped.
 */
export async function importLegacyData(teacherId) {
  const [{ rows: oldGroups }, { rows: oldAttendance }, { rows: oldSubmissions }] = await Promise.all([
    query('SELECT name, to_jsonb(students) AS students FROM public.groups ORDER BY lower(name)'),
    query('SELECT group_name, day, records FROM public.attendance ORDER BY group_name, day'),
    query('SELECT group_name, student_name, stage, lesson, hw, data, ts FROM public.submissions ORDER BY group_name, student_name, ts'),
  ]);
  const groups = collectLegacyGroups({ groups: oldGroups, attendance: oldAttendance, submissions: oldSubmissions });

  return tx(async (client) => {
    const targetGroups = new Map();
    let groupsCreated = 0;
    let studentsCreated = 0;
    let attendanceCopied = 0;
    let submissionsCopied = 0;

    for (const source of groups) {
      const key = legacyGroupKey(source.name);
      let { rows: [group] } = await client.query(
        `SELECT id FROM groups
          WHERE teacher_id=$1 AND lower(name)=lower($2) AND section=''`,
        [teacherId, source.name]);
      if (!group) {
        let code;
        for (let attempt = 0; attempt < 8; attempt++) {
          const candidate = randomCode(6);
          const { rowCount } = await client.query('SELECT 1 FROM groups WHERE code=$1', [candidate]);
          if (!rowCount) { code = candidate; break; }
        }
        if (!code) throw new Error(`Could not create an access code for group "${source.name}"`);
        ({ rows: [group] } = await client.query(
          `INSERT INTO groups(teacher_id, name, section, code)
           VALUES ($1,$2,'',$3) RETURNING id`,
          [teacherId, source.name, code]));
        groupsCreated++;
      }
      targetGroups.set(key, group.id);

      for (const name of source.students) {
        const inserted = await client.query(
          'INSERT INTO students(group_id, name) VALUES ($1,$2) ON CONFLICT DO NOTHING',
          [group.id, name]);
        studentsCreated += inserted.rowCount;
      }
    }

    const targetStudents = new Map();
    for (const [key, groupId] of targetGroups) {
      const { rows } = await client.query('SELECT id, name FROM students WHERE group_id=$1', [groupId]);
      targetStudents.set(key, new Map(rows.map((row) => [legacyGroupKey(row.name), row.id])));
    }

    const attendanceOccurrences = new Map();
    for (const row of oldAttendance) {
      const groupId = targetGroups.get(legacyGroupKey(row.group_name)) || null;
      const baseHash = legacySourceHash(teacherId, 'attendance', row);
      const occurrence = attendanceOccurrences.get(baseHash) || 0;
      attendanceOccurrences.set(baseHash, occurrence + 1);
      const inserted = await client.query(
        `INSERT INTO legacy_attendance(teacher_id, group_id, group_name, day, records, source_hash)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6) ON CONFLICT (source_hash) DO NOTHING`,
        [teacherId, groupId, row.group_name, row.day, JSON.stringify(row.records), legacySourceHash(teacherId, 'attendance', row, occurrence)]);
      attendanceCopied += inserted.rowCount;
    }

    const submissionOccurrences = new Map();
    for (const row of oldSubmissions) {
      const groupKey = legacyGroupKey(row.group_name);
      const groupId = targetGroups.get(groupKey) || null;
      const studentId = targetStudents.get(groupKey)?.get(legacyGroupKey(row.student_name)) || null;
      const baseHash = legacySourceHash(teacherId, 'submission', row);
      const occurrence = submissionOccurrences.get(baseHash) || 0;
      submissionOccurrences.set(baseHash, occurrence + 1);
      const inserted = await client.query(
        `INSERT INTO legacy_submissions(
           teacher_id, group_id, student_id, group_name, student_name, stage, lesson, hw, data, legacy_ts, source_hash
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)
         ON CONFLICT (source_hash) DO NOTHING`,
        [teacherId, groupId, studentId, row.group_name, row.student_name, row.stage, row.lesson, row.hw,
          JSON.stringify(row.data), row.ts, legacySourceHash(teacherId, 'submission', row, occurrence)]);
      submissionsCopied += inserted.rowCount;
    }

    return { groupsCreated, studentsCreated, attendanceCopied, submissionsCopied };
  });
}
