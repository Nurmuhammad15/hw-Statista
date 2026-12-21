import { log } from 'node:console';
import process from 'node:process';
import { ensureSchema, pool, query, tx, dbSchema } from '../lib/db.js';
import { randomCode } from '../lib/auth-core.js';
import { collectLegacyGroups, legacyGroupKey, legacySourceHash } from '../lib/legacy-import.js';

const teacherLogin = String(process.env.LEGACY_TEACHER_LOGIN || '').trim();
if (!dbSchema || dbSchema === 'public') {
  throw new Error('Set DB_SCHEMA to a new schema name (for example "statista") before importing.');
}
if (!teacherLogin) throw new Error('Set LEGACY_TEACHER_LOGIN to the teacher account created in the new schema.');

try {
  await ensureSchema();

  const { rows: [teacher] } = await query(
    'SELECT id FROM teachers WHERE lower(login)=lower($1)', [teacherLogin]);
  if (!teacher) {
    throw new Error(`Teacher "${teacherLogin}" was not found in schema "${dbSchema}". Create the account in the admin panel first.`);
  }

  const [{ rows: oldGroups }, { rows: oldAttendance }, { rows: oldSubmissions }] = await Promise.all([
    query('SELECT name, to_jsonb(students) AS students FROM public.groups ORDER BY lower(name)'),
    query('SELECT group_name, day, records FROM public.attendance ORDER BY group_name, day'),
    query('SELECT group_name, student_name, stage, lesson, hw, data, ts FROM public.submissions ORDER BY group_name, student_name, ts'),
  ]);
  const groups = collectLegacyGroups({ groups: oldGroups, attendance: oldAttendance, submissions: oldSubmissions });

  const result = await tx(async (client) => {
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
        [teacher.id, source.name]);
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
          [teacher.id, source.name, code]));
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
      const groupKey = legacyGroupKey(row.group_name);
      const groupId = targetGroups.get(groupKey) || null;
      const occurrence = attendanceOccurrences.get(legacySourceHash(teacher.id, 'attendance', row)) || 0;
      const baseHash = legacySourceHash(teacher.id, 'attendance', row);
      attendanceOccurrences.set(baseHash, occurrence + 1);
      const inserted = await client.query(
        `INSERT INTO legacy_attendance(teacher_id, group_id, group_name, day, records, source_hash)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6) ON CONFLICT (source_hash) DO NOTHING`,
        [teacher.id, groupId, row.group_name, row.day, JSON.stringify(row.records), legacySourceHash(teacher.id, 'attendance', row, occurrence)]);
      attendanceCopied += inserted.rowCount;
    }

    const submissionOccurrences = new Map();
    for (const row of oldSubmissions) {
      const groupKey = legacyGroupKey(row.group_name);
      const groupId = targetGroups.get(groupKey) || null;
      const studentId = targetStudents.get(groupKey)?.get(legacyGroupKey(row.student_name)) || null;
      const baseHash = legacySourceHash(teacher.id, 'submission', row);
      const occurrence = submissionOccurrences.get(baseHash) || 0;
      submissionOccurrences.set(baseHash, occurrence + 1);
      const inserted = await client.query(
        `INSERT INTO legacy_submissions(
           teacher_id, group_id, student_id, group_name, student_name, stage, lesson, hw, data, legacy_ts, source_hash
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)
         ON CONFLICT (source_hash) DO NOTHING`,
        [teacher.id, groupId, studentId, row.group_name, row.student_name, row.stage, row.lesson, row.hw,
          JSON.stringify(row.data), row.ts, legacySourceHash(teacher.id, 'submission', row, occurrence)]);
      submissionsCopied += inserted.rowCount;
    }

    return { groupsCreated, studentsCreated, attendanceCopied, submissionsCopied };
  });

  log(`Legacy import completed in schema "${dbSchema}".`);
  log(JSON.stringify(result, null, 2));
} finally {
  await pool.end();
}
