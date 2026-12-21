// @vitest-environment jsdom
// Sahifalarni render qilib, runtime xatolari (import, hook, undefined) yo'qligini tekshiradi. fetch mock qilingan.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';

const student = { role: 'student', id: 1, name: 'Ali Valiyev', groupId: 1, groupName: 'Elementary', groupSection: 'A', targetBand: 7 };
const teacher = { role: 'teacher', id: 1, name: 'Mr. Azizbek', login: 'azizbek' };
const admin = { role: 'admin', id: 0, name: 'Admin', login: 'admin' };
const adminTeacher = { id: 1, name: 'Mr. Azizbek', login: 'azizbek', schoolId: 1, schoolName: 'College No. 1', groups: 2, students: 25 };
const lesson = { id: 'abc', title: 'Speaking', groupId: 1, groupLabel: 'Elementary A', scheduledAt: new Date().toISOString(), durationMin: 60, status: 'live', hasPassword: false, participants: 2 };
const hw = { id: 5, title: 'Writing Task 2', type: 'writing', details: 'x', attachments: [], dueAt: null, groupLabel: 'Elementary A', status: 'not_started', submitted: 1, graded: 0, total: 3 };
const me = { points: 120, weekPoints: 20, rank: 2, rankSize: 5, schoolRank: 3, schoolSize: 9, rankDelta: 1, streak: 3, overall: 6.5, targetBand: 7,
  skills: ['listening', 'reading', 'writing', 'speaking'].map((skill) => ({ skill, band: 6.5, delta: 0.5, count: 3 })),
  series: Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, band: i > 5 ? 6.5 : null })),
  homework: { total: 3, done: 1, in_progress: 0 }, attendance: { attended: 1, held: 2 }, achievements: [{ id: 'a', title: 'A', earned: true }] };
const board = { students: [{ id: 1, name: 'Ali Valiyev', groupLabel: 'Elementary A', points: 120, week: 20, rank: 1, me: true }], me: { rank: 1, points: 120, name: 'Ali Valiyev' }, groups: [{ id: 1, label: 'Elementary A', points: 120, students: 1, rank: 1, me: true }] };
const group = { id: 1, name: 'Elementary', section: 'A', label: 'Elementary A', code: 'ABC234', studentCount: 1, liveLessonId: null };

const routes = {
  'auth/me': () => ({ user: student }),
  'lessons/mine': () => ({ lessons: [lesson] }), 'lessons/list': () => ({ lessons: [lesson] }),
  'homework/list': () => ({ homework: [hw] }),
  'homework/get': () => ({ homework: hw, submission: null, roster: [{ studentId: 1, name: 'Ali Valiyev', submission: null }] }),
  'progress/me': () => me, 'progress/leaderboard': () => board, 'progress/results': () => ({ results: [] }),
  'progress/notifications': () => ({ notifications: [{ id: 1, kind: 'lesson', title: 'Yangi dars', body: 'x', read: false, createdAt: new Date().toISOString() }], unread: 1 }),
  'progress/teacher-overview': () => ({ stats: { groups: 1, students: 1, lessons: 1, homework: 1, attendancePct: 80, totalPoints: 100 }, weekly: [1, 2, 3, 4].map((i) => ({ label: `Hafta ${i}`, pct: i * 20 })) }),
  'admin/overview': () => ({ totals: { schools: 1, teachers: 1, students: 25, groups: 2 }, schools: [{ id: 1, name: 'College No. 1', teachers: 1, students: 25 }], teachers: [adminTeacher] }),
  'admin/school': () => ({ school: { id: 1, name: 'College No. 1', teachers: 1, students: 25 }, teachers: [adminTeacher] }),
  'groups/list': () => ({ groups: [group] }), 'groups/students': () => ({ group, students: [{ id: 1, name: 'Ali Valiyev', points: 10, submitted: 1, login: 'ali.valiyev', hasPassword: true, lastSeen: null }] }),
  'legacy/group': () => ({
    attendance: [{ day: '2024-01-01', records: { 'Student Example': 'present' } }],
    submissions: [{ student_name: 'Student Example', stage: 'Writing', lesson: 'Lesson 1', hw: 'Essay', data: { files: [] }, legacy_ts: '1704067200000' }],
  }),
};
const storage = new Map();
const localStorageMock = {
  clear: () => storage.clear(),
  getItem: (key) => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};

function mockFetch() {
  global.fetch = vi.fn(async (url) => {
    const u = new URL(url, 'http://x');
    const key = `${u.pathname.replace('/api/', '')}/${u.searchParams.get('action')}`;
    const fn = routes[key];
    if (!fn) return { ok: false, status: 404, json: async () => ({ ok: false, msg: `no mock ${key}` }) };
    return { ok: true, status: 200, json: async () => ({ ok: true, ...fn() }) };
  });
}

async function mount(path, user) {
  localStorage.setItem('statista.session', JSON.stringify({ token: 't', user }));
  routes['auth/me'] = () => ({ user });
  return render(<MemoryRouter initialEntries={[path]}><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></MemoryRouter>);
}

beforeEach(() => { cleanup(); vi.stubGlobal('localStorage', localStorageMock); localStorage.clear(); mockFetch(); globalThis.ResizeObserver = class { observe() {} disconnect() {} }; });

describe('ommaviy sahifalar', () => {
  it('Landing', async () => { render(<MemoryRouter><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></MemoryRouter>); expect(await screen.findByText(/I'm a student/)).toBeTruthy(); });
  it('Student login', async () => { render(<MemoryRouter initialEntries={['/login']}><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></MemoryRouter>); expect(await screen.findByText(/Student/)).toBeTruthy(); expect(await screen.findByLabelText(/Password/)).toBeTruthy(); expect(screen.queryByText(/Group code/)).toBeNull(); });
  it('Teacher login', async () => { render(<MemoryRouter initialEntries={['/teacher/login']}><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></MemoryRouter>); expect(await screen.findByText(/Teacher/)).toBeTruthy(); });
});

describe("o'quvchi sahifalari", () => {
  const cases = [['/app', /Welcome/], ['/app/lessons', /Live lessons/], ['/app/homework', /Homework/], ['/app/homework/5', /Writing Task 2/], ['/app/progress', /Band trend/], ['/app/leaderboard', /Leaderboard/], ['/app/notifications', /Yangi dars/], ['/app/settings', /Settings/]];
  for (const [path, re] of cases) it(path, async () => { await mount(path, student); expect((await screen.findAllByText(re, {}, { timeout: 3000 })).length).toBeGreaterThan(0); });
});

describe('admin pages', () => {
  const cases = [['/admin', /Add school/], ['/admin/schools/1', /Add teacher/], ['/admin/settings', /Passkey/]];
  for (const [path, re] of cases) it(path, async () => { await mount(path, admin); expect((await screen.findAllByText(re, {}, { timeout: 3000 })).length).toBeGreaterThan(0); });
  it('shows students per teacher and the school block', async () => { await mount('/admin', admin); expect((await screen.findAllByText('25')).length).toBeGreaterThan(1); expect((await screen.findAllByText('College No. 1')).length).toBeGreaterThan(0); });
  it('admin login page', async () => { render(<MemoryRouter initialEntries={['/admin/login']}><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></MemoryRouter>); expect(await screen.findByText(/passkey verification once every 7 days/)).toBeTruthy(); expect(await screen.findByLabelText(/One-time setup secret/)).toBeTruthy(); });
  it('a teacher cannot open the admin panel', async () => { await mount('/admin', teacher); await waitFor(() => expect(screen.queryByText(/Add school/)).toBeNull()); });
});

describe('ustoz sahifalari', () => {
  const cases = [['/teacher', /Create live lesson/], ['/teacher/groups', /My groups/], ['/teacher/groups/1', /Add a student/], ['/teacher/lessons', /Live lessons/], ['/teacher/homework', /Homework/], ['/teacher/homework/5', /Answers/], ['/teacher/analytics', /Analytics/], ['/teacher/settings', /Settings/]];
  for (const [path, re] of cases) it(path, async () => { await mount(path, teacher); expect((await screen.findAllByText(re, {}, { timeout: 3000 })).length).toBeGreaterThan(0); });
  it('shows imported legacy records as read-only history', async () => {
    await mount('/teacher/groups/1', teacher);
    expect(await screen.findByText('Imported history (read-only)')).toBeTruthy();
    expect(await screen.findByText('2024-01-01')).toBeTruthy();
    expect(await screen.findByText(/Student Example · Essay/)).toBeTruthy();
  });
  it("o'quvchi ustoz sahifasiga kira olmaydi", async () => { await mount('/teacher', student); await waitFor(() => expect(screen.queryByText(/Create live lesson/)).toBeNull()); });
});
