const KEY = 'statista.theme';
export const getTheme = () => localStorage.getItem(KEY) || 'light'; // asosiy tema — yorug'
export function applyTheme(t = getTheme()) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem(KEY, t);
}
export const toggleTheme = () => { const n = getTheme() === 'dark' ? 'light' : 'dark'; applyTheme(n); return n; };
