// Brauzerda saqlanadigan sessiya (token asosida kirish — to'liq ro'yxatdan o'tish shart emas).
const KEY = 'statista.session';

export function getSession() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
export function setSession(s) { localStorage.setItem(KEY, JSON.stringify(s)); }
export function clearSession() { localStorage.removeItem(KEY); }
export const getToken = () => getSession()?.token || '';
