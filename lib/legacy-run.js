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

      const names = source.students;
      if (names.length) {
        const inserted = await client.query(
          'INSERT INTO students(group_id, name) SELECT $1::int, unnest($2::text[]) ON CONFLICT DO NOTHING',
          [group.id, names]);
        studentsCreated += inserted.rowCount;
      }
    }

    const targetStudents = new Map();
    for (const [key, groupId] of targetGroups) {
      const { rows } = await client.query('SELECT id, name FROM students WHERE group_id=$1', [groupId]);
      targetStudents.set(key, new Map(rows.map((row) => [legacyGroupKey(row.name), row.id])));
    }

    const attendanceOccurrences = new Map();
    const attendanceRows = oldAttendance.map((row) => {
      const baseHash = legacySourceHash(teacherId, 'attendance', row);
      const occurrence = attendanceOccurrences.get(baseHash) || 0;
      attendanceOccurrences.set(baseHash, occurrence + 1);
      return {
        group_id: targetGroups.get(legacyGroupKey(row.group_name)) || null,
        group_name: row.group_name,
        day: row.day,
        records: row.records,
        source_hash: legacySourceHash(teacherId, 'attendance', row, occurrence),
      };
    });
    attendanceCopied = await insertInChunks(client, attendanceRows,
      `INSERT INTO legacy_attendance(teacher_id, group_id, group_name, day, records, source_hash)
       SELECT $2::int, x.group_id, x.group_name, x.day, x.records, x.source_hash
         FROM jsonb_to_recordset($1::jsonb) AS x(group_id int, group_name text, day text, records jsonb, source_hash text)
       ON CONFLICT (source_hash) DO NOTHING`, teacherId);

    const submissionOccurrences = new Map();
    const submissionRows = oldSubmissions.map((row) => {
      const groupKey = legacyGroupKey(row.group_name);
      const baseHash = legacySourceHash(teacherId, 'submission', row);
      const occurrence = submissionOccurrences.get(baseHash) || 0;
      submissionOccurrences.set(baseHash, occurrence + 1);
      return {
        group_id: targetGroups.get(groupKey) || null,
        student_id: targetStudents.get(groupKey)?.get(legacyGroupKey(row.student_name)) || null,
        group_name: row.group_name,
        student_name: row.student_name,
        stage: row.stage ?? '',
        lesson: row.lesson ?? '',
        hw: row.hw ?? '',
        data: row.data,
        legacy_ts: row.ts,
        source_hash: legacySourceHash(teacherId, 'submission', row, occurrence),
      };
    });
    submissionsCopied = await insertInChunks(client, submissionRows,
      `INSERT INTO legacy_submissions(teacher_id, group_id, student_id, group_name, student_name, stage, lesson, hw, data, legacy_ts, source_hash)
       SELECT $2::int, x.group_id, x.student_id, x.group_name, x.student_name, x.stage, x.lesson, x.hw, x.data, x.legacy_ts, x.source_hash
         FROM jsonb_to_recordset($1::jsonb) AS x(group_id int, student_id int, group_name text, student_name text, stage text, lesson text, hw text, data jsonb, legacy_ts bigint, source_hash text)
       ON CONFLICT (source_hash) DO NOTHING`, teacherId);

    return { groupsCreated, studentsCreated, attendanceCopied, submissionsCopied };
  });
}

// One round trip per chunk instead of one per row: serverless functions have a short time limit.
async function insertInChunks(client, rows, sql, teacherId, size = 200) {
  let inserted = 0;
  for (let i = 0; i < rows.length; i += size) {
    const result = await client.query(sql, [JSON.stringify(rows.slice(i, i + size)), teacherId]);
    inserted += result.rowCount;
  }
  return inserted;
}
