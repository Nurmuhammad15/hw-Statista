// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, getToken, setSession } from '../src/lib/session';

const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  };
};

const goto = (path) => window.history.pushState({}, '', path);

describe('per-role sessions', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    goto('/');
  });

  it('keeps admin, teacher and student sign-ins independent', () => {
    setSession({ token: 'admin-token', user: { role: 'admin' } });
    setSession({ token: 'teacher-token', user: { role: 'teacher' } });
    setSession({ token: 'student-token', user: { role: 'student' } });

    goto('/admin/settings');
    expect(getToken()).toBe('admin-token');
    goto('/teacher/groups');
    expect(getToken()).toBe('teacher-token');
    goto('/app/homework');
    expect(getToken()).toBe('student-token');
  });

  it('signing out of one role leaves the others signed in', () => {
    setSession({ token: 'admin-token', user: { role: 'admin' } });
    setSession({ token: 'teacher-token', user: { role: 'teacher' } });

    goto('/teacher');
    clearSession();
    expect(getToken()).toBe('');
    goto('/admin');
    expect(getToken()).toBe('admin-token');
  });

  it('uses the tab\'s last role on pages without a role in the address', () => {
    setSession({ token: 'teacher-token', user: { role: 'teacher' } });
    setSession({ token: 'student-token', user: { role: 'student' } });

    goto('/teacher');
    expect(getToken()).toBe('teacher-token');
    goto('/room/abc');
    expect(getToken()).toBe('teacher-token');
  });
});
