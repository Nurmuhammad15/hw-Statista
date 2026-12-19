// Brauzerda saqlanadigan sessiya (token asosida kirish — to'liq ro'yxatdan o'tish shart emas).
const KEY = 'statista.session';
const RESUME = 'statista.resume';

export function getSession() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
export function setSession(s) { localStorage.setItem(KEY, JSON.stringify(s)); }
export function clearSession() { localStorage.removeItem(KEY); }
export const getToken = () => getSession()?.token || '';

// O'quvchining "qurilma kaliti": shu ism boshqa odam tomonidan egallanib qolmasligi uchun.
const rkey = (code, name) => `${String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')}:${String(name).trim().toLowerCase()}`;
export function getResumeKey(code, name) {
  try { return JSON.parse(localStorage.getItem(RESUME) || '{}')[rkey(code, name)] || ''; } catch { return ''; }
}
export function setResumeKey(code, name, key) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem(RESUME) || '{}'); } catch { /* bo'sh */ }
  all[rkey(code, name)] = key;
  localStorage.setItem(RESUME, JSON.stringify(all));
}
