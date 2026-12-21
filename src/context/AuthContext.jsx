import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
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

  // Admin sign-in uses a password followed by a registered passkey. The setup secret is only for first enrollment.
  const loginAdmin = useCallback(async (login, password, setupToken) => {
    const bootstrap = !!setupToken;
    const options = await api.post('auth', bootstrap ? 'admin-passkey-bootstrap-options' : 'admin-passkey-login-options', {
      login,
      password,
      ...(bootstrap ? { setupToken } : {}),
    });
    const response = bootstrap
      ? await startRegistration({ optionsJSON: options.options })
      : await startAuthentication({ optionsJSON: options.options });
    const r = await api.post('auth', bootstrap ? 'admin-passkey-bootstrap' : 'admin-passkey-login', {
      flow: options.flow,
      response,
    });
    setSession({ token: r.session, user: r.user });
    setUser(r.user);
    return r.user;
  }, []);

  const addAdminPasskey = useCallback(async () => {
    const options = await api.post('auth', 'admin-passkey-add-options');
    const response = await startRegistration({ optionsJSON: options.options });
    await api.post('auth', 'admin-passkey-add', { flow: options.flow, response });
  }, []);

  const value = useMemo(() => ({ user, ready, loginTeacher, loginStudent, loginAdmin, addAdminPasskey, logout }), [user, ready, loginTeacher, loginStudent, loginAdmin, addAdminPasskey, logout]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);
