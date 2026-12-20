// Uchidan-uchiga API testi. Server ishlayotgan bo'lishi kerak: `npm run dev:api` (yoki `npm start`).
// Muhim tekshiruv: boshqa guruh o'quvchisi darsni ko'rmaydi va xonaga kira olmaydi.
const BASE = process.env.BASE_URL || 'http://localhost:3001';
const ADMIN = process.env.ADMIN_LOGIN || 'admin';
const ADMIN_PASS = process.env.ADMIN_TEST_PASSWORD || 'secret123456';
const ADMIN_SECRET = process.env.ADMIN_TOTP_SECRET || 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
let adminStep = 0;   // the server runs with ADMIN_TOTP_TEST_MODE=1 (wide window, no replay check)
const adminCode = () => generateTotp(ADMIN_SECRET, Date.now() + (++adminStep) * 30000);
const adminLogin = (extra = {}) => call('/api/auth?action=admin-login', { method: 'POST', body: { login: ADMIN, password: ADMIN_PASS, code: adminCode(), ...extra } });
import { generateTotp } from '../api/_lib/totp.js';
let passed = 0;

async function call(path, { method = 'GET', body, token, room } = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(room ? { 'X-Room-Token': room } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = {};
  try { json = await r.json(); } catch { /* fayl javobi */ }
  return { status: r.status, ...json };
}
function check(name, cond, extra = '') {
  if (!cond) { console.error(`❌ ${name} ${extra}`); process.exit(1); }
  passed++; console.log(`✅ ${name}`);
}

const suffix = Math.random().toString(36).slice(2, 6);
// --- Admin creates a school and a teacher
const A = await adminLogin();
check('Admin signs in (password + 2-step code)', A.ok && A.session);
const a = A.session;
check('Wrong admin password is rejected', (await adminLogin({ password: 'wrong-password' })).status === 401);
check('Admin sign-in without the 2-step code is rejected', (await adminLogin({ code: '' })).status === 401);
check('Wrong 2-step code is rejected', (await adminLogin({ code: '000000' })).status === 401);
check('Wrong admin username is rejected', (await adminLogin({ login: 'nobody-here' })).status === 401);
check('Admin API needs an admin session', (await call('/api/admin?action=overview', { token: 'garbage' })).status === 401);
const school = (await call('/api/admin?action=school-create', { method: 'POST', token: a, body: { name: `School ${suffix}` } })).school;
check('Admin creates a school', !!school?.id);
check('Duplicate school name is rejected', (await call('/api/admin?action=school-create', { method: 'POST', token: a, body: { name: `school ${suffix.toUpperCase()}` } })).status === 409);
const LOGIN = `teacher${suffix}`; const PASS = 'Teacher#12345';
const mkTeacher = (login) => call('/api/admin?action=teacher-create', { method: 'POST', token: a, body: { school_id: school.id, name: 'Test Teacher', login, password: PASS } });
const tc = await mkTeacher(LOGIN);
check('Admin adds a teacher to the school', tc.ok && tc.teacher?.id);
check('Duplicate teacher username is rejected', (await mkTeacher(LOGIN.toUpperCase())).status === 409);
check('Short teacher password is rejected', (await call('/api/admin?action=teacher-create', { method: 'POST', token: a, body: { school_id: school.id, name: 'X Y', login: `x${suffix}`, password: '123' } })).status === 400);
const T = await call('/api/auth?action=teacher-login', { method: 'POST', body: { login: LOGIN, password: PASS } });
check('Teacher signs in', T.ok && T.session);
const t = T.session;
check('Teacher cannot use the admin API', (await call('/api/admin?action=overview', { token: t })).status === 401);
check('Admin session cannot use the teacher API', (await call('/api/groups?action=list', { token: a })).status === 401);
check("Noto'g'ri parol rad etildi", (await call('/api/auth?action=teacher-login', { method: 'POST', body: { login: LOGIN, password: 'xxx' } })).status === 401);

// --- Guruhlar: bir xil nom, turli bo'lim
const gA = (await call('/api/groups?action=create', { method: 'POST', token: t, body: { name: `Elementary-${suffix}`, section: 'A' } })).group;
const gB = (await call('/api/groups?action=create', { method: 'POST', token: t, body: { name: `Elementary-${suffix}`, section: 'B' } })).group;
check('Bir xil nomli ikki parallel guruh yaratildi', gA && gB && gA.id !== gB.id);
check('Aynan bir xil guruhni takror yaratib bo\'lmaydi', (await call('/api/groups?action=create', { method: 'POST', token: t, body: { name: `Elementary-${suffix}`, section: 'a' } })).status === 409);

// --- Students are created by the teacher and sign in with username + password
const mkStudent = (g, name, login) => call('/api/groups?action=add-student', { method: 'POST', token: t, body: { group_id: g.id, name, login, password: 'secret123' } });
const aliLogin = `ali${suffix}`; const valiLogin = `vali${suffix}`;
check("Teacher adds students to their groups", (await mkStudent(gA, 'Ali Valiyev', aliLogin)).ok && (await mkStudent(gB, 'Vali Aliyev', valiLogin)).ok);
check('Duplicate username is rejected', (await mkStudent(gB, 'Other Person', aliLogin.toUpperCase())).status === 409);
const ali = await call('/api/auth?action=student-login', { method: 'POST', body: { login: aliLogin, password: 'secret123' } });
const vali = await call('/api/auth?action=student-login', { method: 'POST', body: { login: valiLogin, password: 'secret123' } });
check('Students sign in with username and password', ali.ok && vali.ok && ali.user.groupId === gA.id && vali.user.groupId === gB.id);
check('Wrong password is rejected', (await call('/api/auth?action=student-login', { method: 'POST', body: { login: aliLogin, password: 'wrong-pass' } })).status === 401);
check('Unknown username is rejected', (await call('/api/auth?action=student-login', { method: 'POST', body: { login: `nobody${suffix}`, password: 'secret123' } })).status === 401);
let sA = ali.session; const sB = vali.session;

// --- Dars yaratish: faqat ustoz, guruh majburiy
check("O'quvchi dars yarata olmaydi", (await call('/api/lessons?action=create', { method: 'POST', token: sA, body: { group_id: gA.id } })).status === 401);
check('Guruhsiz dars yaratib bo\'lmaydi', (await call('/api/lessons?action=create', { method: 'POST', token: t, body: { title: 'X' } })).status === 400);
const L = (await call('/api/lessons?action=create', { method: 'POST', token: t, body: { group_id: gA.id, title: 'Speaking A', duration_min: 60 } })).lesson;
check('Dars A guruhi uchun yaratildi', L && L.groupId === gA.id && L.status === 'scheduled');

// --- Ko'rinish izolyatsiyasi
const mineA = await call('/api/lessons?action=mine', { token: sA });
const mineB = await call('/api/lessons?action=mine', { token: sB });
check("A guruh o'quvchisi darsni ko'radi", mineA.lessons.some((l) => l.id === L.id));
check("B guruh o'quvchisi darsni KO'RMAYDI", !mineB.lessons.some((l) => l.id === L.id));
check("B guruh o'quvchisi xonaga kira olmaydi (404)", (await call('/api/lessons?action=enter', { method: 'POST', token: sB, body: { lesson_id: L.id } })).status === 404);
check('Dars boshlanmaguncha o\'quvchi kira olmaydi (409)', (await call('/api/lessons?action=enter', { method: 'POST', token: sA, body: { lesson_id: L.id } })).status === 409);

const tEnter = await call('/api/lessons?action=enter', { method: 'POST', token: t, body: { lesson_id: L.id } });
check('Ustoz xonaga kirdi (dars live)', tEnter.ok && tEnter.role === 'teacher');
const aEnter = await call('/api/lessons?action=enter', { method: 'POST', token: sA, body: { lesson_id: L.id } });
check("A guruh o'quvchisi xonaga kirdi", aEnter.ok && aEnter.role === 'student');
check("B guruh o'quvchisi live darsga ham kira olmaydi", (await call('/api/lessons?action=enter', { method: 'POST', token: sB, body: { lesson_id: L.id } })).status === 404);

// --- Xona: ishtirokchilar, signal, kick
const tp = `tr-${L.id.slice(0, 8)}-aaaa11`; const sp = `st-${L.id.slice(0, 8)}-bbbb22`;
const j1 = await call('/api/room?action=join', { method: 'POST', room: tEnter.room, body: { peer_id: tp } });
const j2 = await call('/api/room?action=join', { method: 'POST', room: aEnter.room, body: { peer_id: sp } });
check('Ishtirokchilar ro\'yxati', j2.participants.length === 2 && j1.ok);
check("Noto'g'ri peer_id rad etildi", (await call('/api/room?action=join', { method: 'POST', room: aEnter.room, body: { peer_id: tp } })).status === 400);
check('Signal yuborildi', (await call('/api/signal?action=send', { method: 'POST', room: tEnter.room, body: { from: tp, to: sp, type: 'offer', data: '{}' } })).delivered);
check("Signalni soxtalashtirib bo'lmaydi", (await call('/api/signal?action=send', { method: 'POST', room: aEnter.room, body: { from: tp, to: sp, type: 'offer', data: '{}' } })).status === 403);
check('Signal olindi', (await call(`/api/signal?action=poll&peer_id=${sp}&since=0`, { room: aEnter.room })).messages.length === 1);
check("O'quvchi o'quvchini chiqara olmaydi", (await call('/api/room?action=kick', { method: 'POST', room: aEnter.room, body: { peer_id: sp } })).status === 403);
check("Ustoz o'quvchini chiqardi", (await call('/api/room?action=kick', { method: 'POST', room: tEnter.room, body: { peer_id: sp } })).ok);
check("Chiqarilgan o'quvchining heartbeat'i 403", (await call('/api/room?action=heartbeat', { method: 'POST', room: aEnter.room, body: { peer_id: sp } })).status === 403);
check("Chiqarilgan o'quvchi qayta kira olmaydi", (await call('/api/lessons?action=enter', { method: 'POST', token: sA, body: { lesson_id: L.id } })).status === 403);

// --- Uy vazifasi, ball, reyting
const H = (await call('/api/homework?action=create', { method: 'POST', token: t, body: { group_id: gA.id, title: 'Writing Task 2', type: 'writing', details: 'Opinion essay' } })).homework;
check('Uy vazifasi yaratildi', H?.id);
check("B guruh o'quvchisi A vazifasini ko'ra olmaydi", (await call(`/api/homework?action=get&id=${H.id}`, { token: sB })).status === 404);
check("B guruh ro'yxatida yo'q", !(await call('/api/homework?action=list', { token: sB })).homework.some((h) => h.id === H.id));
check("A guruh ro'yxatida bor (not_started)", (await call('/api/homework?action=list', { token: sA })).homework.find((h) => h.id === H.id)?.status === 'not_started');
check('Qoralama saqlandi', (await call('/api/homework?action=save', { method: 'POST', token: sA, body: { homework_id: H.id, answer_text: 'draft' } })).submission.status === 'in_progress');
const sub = (await call('/api/homework?action=save', { method: 'POST', token: sA, body: { homework_id: H.id, answer_text: 'Final essay', submit: true } })).submission;
check('Topshirildi', sub.status === 'submitted');
await call('/api/homework?action=save', { method: 'POST', token: sA, body: { homework_id: H.id, answer_text: 'Final essay v2', submit: true } });
check('Baholash', (await call('/api/homework?action=grade', { method: 'POST', token: t, body: { submission_id: sub.id, score: 80, band: 6.5, feedback: 'Good' } })).ok);
const me = await call('/api/progress?action=me', { token: sA });
check('Ball: 10 (dars) + 10 (vazifa) + 80 (baho) = 100', me.points === 100, JSON.stringify({ p: me.points }));
check('Writing band hisoblandi', me.skills.find((s) => s.skill === 'writing').band === 6.5);
const tr = await call('/api/progress?action=results-add', { method: 'POST', token: sA, body: { skill: 'listening', label: 'Cambridge 17 T1', correct: 32, max: 40 } });
check('Test natijasi: 32/40 → band 7', tr.result.band === 7 && tr.result.pct === 80);
const lb = await call('/api/progress?action=leaderboard&scope=group&period=all', { token: sA });
check('Reyting: A guruhda faqat A o\'quvchilari', lb.students.length === 1 && lb.students[0].name === 'Ali Valiyev' && lb.me.rank === 1);
check('Bildirishnomalar', (await call('/api/progress?action=notifications', { token: sA })).notifications.length >= 2);

// --- Fayl
const up = await call('/api/files?action=upload', { method: 'POST', token: sA, body: { name: 'a.webm', mime: 'audio/webm', data: Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]).toString('base64') } });
check('File with fake type is rejected', (await call('/api/files?action=upload', { method: 'POST', token: sA, body: { name: 'x.png', mime: 'image/png', data: Buffer.from('<script>alert(1)</script>').toString('base64') } })).status === 400);
check('Fayl yuklandi', up.ok);
const fr = await fetch(BASE + up.file.url, { headers: { Authorization: `Bearer ${sA}` } });
check('Fayl egasi o\'qiy oladi', fr.status === 200 && (await fr.arrayBuffer()).byteLength === 8 && fr.headers.get('content-security-policy')?.includes('sandbox'));
check('Boshqa guruh o\'quvchisi faylni ola olmaydi', (await fetch(BASE + up.file.url, { headers: { Authorization: `Bearer ${sB}` } })).status === 404);

// --- Ustoz tomoni va yakun
check('Ustoz analitikasi', (await call('/api/progress?action=teacher-overview', { token: t })).stats.groups >= 2);
check('Teacher changes a student password', (await call('/api/groups?action=set-credentials', { method: 'POST', token: t, body: { student_id: ali.user.id, password: 'newpass123' } })).ok);
check('Student session ends after the password is changed', (await call('/api/progress?action=me', { token: sA })).status === 401);
const aliAgain = await call('/api/auth?action=student-login', { method: 'POST', body: { login: aliLogin, password: 'newpass123' } });
check('New student password works', aliAgain.ok);
sA = aliAgain.session;
check('Dars yakunlandi', (await call('/api/lessons?action=end', { method: 'POST', token: t, body: { lesson_id: L.id } })).ok);
check('Yakunlangan darsga kirib bo\'lmaydi', (await call('/api/lessons?action=enter', { method: 'POST', token: t, body: { lesson_id: L.id } })).status === 410);

// --- Admin panel: counts, edits, 2-step verification, deletes
const ov = await call('/api/admin?action=overview', { token: a });
const mine = ov.teachers?.find((x) => x.id === tc.teacher.id);
check('Admin overview shows students per teacher', mine && mine.students >= 2 && mine.groups >= 2 && mine.schoolId === school.id);
const sd = await call(`/api/admin?action=school&id=${school.id}`, { token: a });
check('School page lists its teachers', sd.teachers?.length === 1 && sd.school.students >= 2);
check('Admin changes a teacher password', (await call('/api/admin?action=teacher-update', { method: 'POST', token: a, body: { id: tc.teacher.id, password: 'NewPass#98765' } })).ok);
check('Teacher session ends after the password is changed', (await call('/api/groups?action=list', { token: t })).status === 401);
check('Old teacher password stops working', (await call('/api/auth?action=teacher-login', { method: 'POST', body: { login: LOGIN, password: PASS } })).status === 401);
check('New teacher password works', (await call('/api/auth?action=teacher-login', { method: 'POST', body: { login: LOGIN, password: 'NewPass#98765' } })).ok);
check('A school with teachers cannot be deleted', (await call('/api/admin?action=school-delete', { method: 'POST', token: a, body: { id: school.id } })).status === 409);


check('Admin deletes the teacher', (await call('/api/admin?action=teacher-delete', { method: 'POST', token: a, body: { id: tc.teacher.id } })).ok);
check('Admin deletes the empty school', (await call('/api/admin?action=school-delete', { method: 'POST', token: a, body: { id: school.id } })).ok);

// tozalash
await call('/api/groups?action=delete', { method: 'POST', token: t, body: { id: gA.id } });
await call('/api/groups?action=delete', { method: 'POST', token: t, body: { id: gB.id } });
console.log(`\n🎉 ${passed} ta tekshiruv muvaffaqiyatli o'tdi`);
