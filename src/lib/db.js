import { createClient } from '@supabase/supabase-js';

// Existing project credentials from the Statista tracker. The publishable key is
// safe to use in the browser only together with the database RLS policies.
const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || 'https://ycsnautlqikzldoyzqgc.supabase.co',
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_jtRiPApacXKmET9FUOtriQ_6q2_IoKp',
);

export async function getGroups() {
  const { data, error } = await supabase.from('groups').select('name,students').order('name');
  if (error) throw error;
  return (data || []).map(row => ({ id: row.name, label: row.name, students: row.students || [], count: (row.students || []).length }));
}

export async function loginStudent({ name, password, groupName }) {
  const { data, error } = await supabase.rpc('student_login', { p_group: groupName, p_student: name.trim(), p_password: password });
  if (error) throw new Error('DB kirish funksiyasi tayyor emas. README dagi SQL migratsiyani bajaring.');
  if (!data) throw new Error('Ism, guruh yoki parol mos kelmadi. Birinchi kirishda standart parol: student123.');
  return { name: name.trim(), role: 'student', group: groupName };
}

export async function loginTeacher({ login, password }) {
  const { data, error } = await supabase.rpc('teacher_login', { p_login: login.trim(), p_password: password });
  if (error) throw new Error('Ustozlar jadvali tayyor emas. README dagi SQL migratsiyani bajaring.');
  if (!data?.length) throw new Error('Login yoki parol noto‘g‘ri.');
  return { name: data[0].display_name, role: 'teacher', teacherId: data[0].id, login: login.trim() };
}

export async function getLessons(groupName, teacher = false) {
  const user = JSON.parse(sessionStorage.getItem('statistaUser') || '{}');
  const { data, error } = teacher
    ? await supabase.rpc('list_teacher_lessons', { p_login: user.login, p_password: sessionStorage.getItem('teacherPassword') })
    : await supabase.rpc('list_student_lessons', { p_group: groupName, p_student: user.name, p_password: sessionStorage.getItem('studentPassword') });
  if (error && error.code === '42P01') return [];
  if (error) throw error;
  return data || [];
}

export async function addLesson({ title, groupName, scheduledAt, teacher }) {
  const user = JSON.parse(sessionStorage.getItem('statistaUser') || '{}');
  const roomResponse = await fetch('/api/lesson?action=create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, hours: 4, scheduledAt, teacherLogin: user.login, teacherPassword: sessionStorage.getItem('teacherPassword') }) });
  const room = await roomResponse.json();
  if (!roomResponse.ok || !room.ok) throw new Error(room.msg || 'Dars xonasi yaratilmadi. Vercel API uchun DATABASE_URL va SESSION_SECRET ni sozlang.');
  const { data, error } = await supabase.rpc('create_group_lesson', { p_login: user.login, p_password: sessionStorage.getItem('teacherPassword'), p_group: groupName, p_title: title, p_scheduled_at: scheduledAt || new Date().toISOString(), p_duration: 60, p_room_id: room.roomId, p_teacher_token: room.teacher, p_student_token: room.student });
  if (error) throw error;
  return data;
}

export async function getAssignments(groupName) {
  let query = supabase.from('assignments').select('*').order('ts', { ascending: false });
  if (groupName) query = query.eq('group_name', groupName);
  const { data, error } = await query;
  if (error && error.code === '42P01') return [];
  if (error) throw error;
  return data || [];
}

export async function getScores(groupName, studentName) {
  let query = supabase.from('test_scores').select('*').eq('group_name', groupName);
  if (studentName) query = query.eq('student_name', studentName);
  const { data, error } = await query;
  if (error && error.code === '42P01') return [];
  if (error) throw error;
  return data || [];
}

export async function getSubmissions(groupName, studentName) {
  let query = supabase.from('submissions').select('*').eq('group_name', groupName);
  if (studentName) query = query.eq('student_name', studentName);
  const { data, error } = await query;
  if (error && error.code === '42P01') return [];
  if (error) throw error;
  return data || [];
}

export async function getAllScores(groupNames) {
  if (!groupNames.length) return [];
  const { data, error } = await supabase.from('test_scores').select('*').in('group_name', groupNames);
  if (error && error.code === '42P01') return [];
  if (error) throw error;
  return data || [];
}
