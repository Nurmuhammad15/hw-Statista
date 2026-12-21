import { createHash } from 'node:crypto';

export const legacyGroupKey = (name) => String(name || '').trim().toLowerCase();

function studentName(value) {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object' && typeof value.name === 'string') return value.name.trim();
  throw new Error('Legacy group contains a student entry without a name');
}

export function collectLegacyGroups({ groups, attendance, submissions }) {
  if (!Array.isArray(groups) || !Array.isArray(attendance) || !Array.isArray(submissions)) {
    throw new Error('Legacy source tables returned an unexpected shape');
  }

  const result = new Map();
  const ensure = (rawName) => {
    const name = String(rawName || '').trim();
    const key = legacyGroupKey(name);
    if (!key) throw new Error('Legacy data contains a group without a name');
    if (!result.has(key)) result.set(key, { name, students: new Map() });
    return result.get(key);
  };
  const addStudent = (group, value) => {
    const name = studentName(value);
    if (name) group.students.set(legacyGroupKey(name), name);
  };

  for (const row of groups) {
    if (!Array.isArray(row.students)) throw new Error(`Legacy students for group "${row.name}" are not an array`);
    const group = ensure(row.name);
    row.students.forEach((value) => addStudent(group, value));
  }
  for (const row of attendance) {
    const group = ensure(row.group_name);
    if (row.records && typeof row.records === 'object' && !Array.isArray(row.records)) {
      Object.keys(row.records).forEach((name) => addStudent(group, name));
    }
  }
  for (const row of submissions) {
    const group = ensure(row.group_name);
    if (row.student_name) addStudent(group, row.student_name);
  }

  return [...result.values()].map(({ name, students }) => ({
    name,
    students: [...students.values()],
  }));
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}

export function legacySourceHash(teacherId, kind, row, occurrence = 0) {
  const payload = JSON.stringify(canonicalize({ teacherId, kind, row, occurrence }));
  return createHash('sha256').update(payload).digest('hex');
}
