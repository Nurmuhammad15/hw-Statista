// Brauzerda saqlanadigan sessiya (token asosida kirish — to'liq ro'yxatdan o'tish shart emas).
// Every role (admin, teacher, student) has its own stored session, so signing in as one role in a browser window never
// signs out another role in a second window. A page picks its role from its address (/admin, /teacher, /app, /login);
// other pages (for example a live lesson room) use the role this browser tab last used.
const ROLES = ['teacher', 'student', 'admin'];
const keyOf = (role) => `statista.session.${role}`;
const LEGACY_KEY = 'statista.session';
const ACTIVE_KEY = 'statista.role';

function roleOfPath(path) {
  if (path.startsWith('/admin')) return 'admin';
  if (path.startsWith('/teacher')) return 'teacher';
  if (path.startsWith('/app') || path === '/login' || path.startsWith('/join')) return 'student';
  return null;
}

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; } };
const readRole = (role) => {
  const own = read(keyOf(role));
  if (own) return own;
  const legacy = read(LEGACY_KEY);
  return legacy?.user?.role === role ? legacy : null;
};
const rememberRole = (role) => { try { sessionStorage.setItem(ACTIVE_KEY, role); if (readRole(role)) localStorage.setItem(ACTIVE_KEY, role); } catch { /* storage unavailable */ } };

/** Role used by the current tab. */
export function currentRole() {
  const fromPath = typeof location !== 'undefined' ? roleOfPath(location.pathname) : null;
  if (fromPath) { rememberRole(fromPath); return fromPath; }
  let active = null;
  try { active = sessionStorage.getItem(ACTIVE_KEY); } catch { /* storage unavailable */ }
  if (active && readRole(active)) return active;
  // Ilova yopilib qayta ochilganda: oxirgi ishlatilgan profil.
  try { active ||= localStorage.getItem(ACTIVE_KEY); } catch { /* storage unavailable */ }
  if (active && readRole(active)) return active;
  return ROLES.find((role) => readRole(role)) || active || 'student';
}

export function getSession() { return readRole(currentRole()); }

export function setSession(s) {
  const role = s?.user?.role;
  if (!ROLES.includes(role)) return;
  localStorage.setItem(keyOf(role), JSON.stringify(s));
  rememberRole(role);
}

export function clearSession() {
  const role = currentRole();
  localStorage.removeItem(keyOf(role));
  if (read(LEGACY_KEY)?.user?.role === role) localStorage.removeItem(LEGACY_KEY);
}

export const getToken = () => getSession()?.token || '';
