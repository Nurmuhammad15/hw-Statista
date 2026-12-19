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
  'groups/list': () => ({ groups: [group] }), 'groups/students': () => ({ group, students: [{ id: 1, name: 'Ali Valiyev', points: 10, submitted: 1, claimed: true, lastSeen: null }] }),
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

beforeEach(() => { cleanup(); localStorage.clear(); mockFetch(); globalThis.ResizeObserver = class { observe() {} disconnect() {} }; });

describe('ommaviy sahifalar', () => {
  it('Landing', async () => { render(<MemoryRouter><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></MemoryRouter>); expect(await screen.findByText(/Men o'quvchiman/)).toBeTruthy(); });
  it('Join', async () => { render(<MemoryRouter initialEntries={['/join?code=abc234']}><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></MemoryRouter>); expect(await screen.findByDisplayValue('ABC234')).toBeTruthy(); });
  it('Teacher login', async () => { render(<MemoryRouter initialEntries={['/teacher/login']}><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></MemoryRouter>); expect(await screen.findByText(/Ustoz/)).toBeTruthy(); });
});

describe("o'quvchi sahifalari", () => {
  const cases = [['/app', /Xush kelibsiz/], ['/app/lessons', /Jonli darslar/], ['/app/homework', /Uy vazifalari/], ['/app/homework/5', /Writing Task 2/], ['/app/progress', /Band dinamikasi/], ['/app/leaderboard', /Reyting/], ['/app/notifications', /Yangi dars/], ['/app/settings', /Sozlamalar/]];
  for (const [path, re] of cases) it(path, async () => { await mount(path, student); expect((await screen.findAllByText(re, {}, { timeout: 3000 })).length).toBeGreaterThan(0); });
});

describe('ustoz sahifalari', () => {
  const cases = [['/teacher', /Jonli dars yaratish/], ['/teacher/groups', /Guruhlarim/], ['/teacher/groups/1', /ABC234/], ['/teacher/lessons', /Jonli darslar/], ['/teacher/homework', /Uy vazifalari/], ['/teacher/homework/5', /Javoblar/], ['/teacher/analytics', /Analitika/], ['/teacher/settings', /Sozlamalar/]];
  for (const [path, re] of cases) it(path, async () => { await mount(path, teacher); expect((await screen.findAllByText(re, {}, { timeout: 3000 })).length).toBeGreaterThan(0); });
  it("o'quvchi ustoz sahifasiga kira olmaydi", async () => { await mount('/teacher', student); await waitFor(() => expect(screen.queryByText(/Jonli dars yaratish/)).toBeNull()); });
});
