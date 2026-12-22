import { log } from 'node:console';
import process from 'node:process';
import { ensureSchema, pool, query, dbSchema } from '../lib/db.js';
import { importLegacyData } from '../lib/legacy-run.js';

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

  const result = await importLegacyData(teacher.id);
  log(`Legacy import completed in schema "${dbSchema}".`);
  log(JSON.stringify(result, null, 2));
} finally {
  await pool.end();
}
