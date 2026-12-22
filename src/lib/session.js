// Brauzerda saqlanadigan sessiya (token asosida kirish — to'liq ro'yxatdan o'tish shart emas).
// The administrator session is kept apart from teacher/student sessions, so signing in as a teacher in the same
// browser does not sign the administrator out (and vice versa). Pages under /admin use the administrator session.
const USER_KEY = 'statista.session';
const ADMIN_KEY = 'statista.admin.session';

const inAdminArea = () => typeof location !== 'undefined' && location.pathname.startsWith('/admin');
const readKey = () => (inAdminArea() ? ADMIN_KEY : USER_KEY);

export function getSession() {
  try { return JSON.parse(localStorage.getItem(readKey())) || null; } catch { return null; }
}
export function setSession(s) { localStorage.setItem(s?.user?.role === 'admin' ? ADMIN_KEY : USER_KEY, JSON.stringify(s)); }
export function clearSession() { localStorage.removeItem(readKey()); }
export const getToken = () => getSession()?.token || '';
