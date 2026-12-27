import { clearCache } from '../hooks/useAsync';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { api, request, setUnauthorizedHandler } from '../lib/api';
import { clearSession, getSession, setSession } from '../lib/session';

// Sign-in requests never carry another role's token, and a wrong password there must not sign anyone out.
const signIn = (action, body) => request('auth', action, { method: 'POST', body, auth: false });

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getSession()?.user || null);
  const [ready, setReady] = useState(!getSession());

  const logout = useCallback(() => { clearSession(); clearCache(); setUser(null); }, []);

  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);

  // Sahifa ochilganda token hali yaroqlimi — tekshiramiz.
  useEffect(() => {
    if (!getSession()) return;
    api.get('auth', 'me')
      .then(({ user: u, session }) => {
        const cur = getSession();
        if (cur?.user?.role !== u.role) return; // shu orada Log out qilingan
        setSession({ ...cur, user: u, token: session || cur.token });
        setUser(u);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const loginTeacher = useCallback(async (login, password) => {
    const r = (clearCache(), await signIn('teacher-login', { login, password }));
    setSession({ token: r.session, user: r.user });
    setUser(r.user);
    return r.user;
  }, []);

  const loginStudent = useCallback(async (login, password) => {
    const r = (clearCache(), await signIn('student-login', { login, password }));
    setSession({ token: r.session, user: r.user });
    setUser(r.user);
    return r.user;
  }, []);

  // A passkey verifies a browser once per week; that browser can use its HttpOnly trust cookie with the password.
  const loginAdmin = useCallback(async (login, password, setupToken) => {
    const bootstrap = !!setupToken;
    let r;
    if (bootstrap) {
      const options = await signIn('admin-passkey-bootstrap-options', { login, password, setupToken });
      const response = await startRegistration({ optionsJSON: options.options });
      r = await signIn('admin-passkey-bootstrap', { flow: options.flow, response });
    } else {
      try {
        r = await signIn('admin-password-login', { login, password });
      } catch (error) {
        if (error.status !== 428 || !error.data?.requiresPasskey) throw error;
        const options = await signIn('admin-passkey-login-options', { login, password });
        const response = await startAuthentication({ optionsJSON: options.options });
        r = await signIn('admin-passkey-login', { flow: options.flow, response });
      }
    }
    setSession({ token: r.session, user: r.user });
    setUser(r.user);
    return r.user;
  }, []);

  const addAdminPasskey = useCallback(async () => {
    const options = await api.post('auth', 'admin-passkey-add-options');
    const assertion = await startAuthentication({ optionsJSON: options.options });
    const registration = await api.post('auth', 'admin-passkey-add-verify', { flow: options.flow, response: assertion });
    const response = await startRegistration({ optionsJSON: registration.options });
    await api.post('auth', 'admin-passkey-add', { flow: registration.flow, response });
  }, []);

  const value = useMemo(() => ({ user, ready, loginTeacher, loginStudent, loginAdmin, addAdminPasskey, logout }), [user, ready, loginTeacher, loginStudent, loginAdmin, addAdminPasskey, logout]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);
