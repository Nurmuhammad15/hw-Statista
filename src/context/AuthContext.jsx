import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from '../lib/api';
import { clearSession, getResumeKey, getSession, setResumeKey, setSession } from '../lib/session';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getSession()?.user || null);
  const [ready, setReady] = useState(!getSession());

  const logout = useCallback(() => { clearSession(); setUser(null); }, []);

  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);

  // Sahifa ochilganda token hali yaroqlimi — tekshiramiz.
  useEffect(() => {
    if (!getSession()) return;
    api.get('auth', 'me')
      .then(({ user: u }) => { setSession({ ...getSession(), user: u }); setUser(u); })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const loginTeacher = useCallback(async (login, password) => {
    const r = await api.post('auth', 'teacher-login', { login, password });
    setSession({ token: r.session, user: r.user });
    setUser(r.user);
    return r.user;
  }, []);

  const joinStudent = useCallback(async (name, code) => {
    const r = await api.post('auth', 'student-join', { name, code, resumeKey: getResumeKey(code, name) });
    if (r.resumeKey) setResumeKey(code, name, r.resumeKey);
    setSession({ token: r.session, user: r.user });
    setUser(r.user);
    return r.user;
  }, []);

  const value = useMemo(() => ({ user, ready, loginTeacher, joinStudent, logout }), [user, ready, loginTeacher, joinStudent, logout]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);
