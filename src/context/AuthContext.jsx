import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from '../lib/api';
import { clearSession, getSession, setSession } from '../lib/session';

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

  const loginStudent = useCallback(async (login, password) => {
    const r = await api.post('auth', 'student-login', { login, password });
    setSession({ token: r.session, user: r.user });
    setUser(r.user);
    return r.user;
  }, []);

  // Admin sign-in: username + password + 6-digit authenticator code, sent together.
  const loginAdmin = useCallback(async (login, password, code) => {
    const r = await api.post('auth', 'admin-login', { login, password, code });
    setSession({ token: r.session, user: r.user });
    setUser(r.user);
    return r.user;
  }, []);

  const value = useMemo(() => ({ user, ready, loginTeacher, loginStudent, loginAdmin, logout }), [user, ready, loginTeacher, loginStudent, loginAdmin, logout]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);
