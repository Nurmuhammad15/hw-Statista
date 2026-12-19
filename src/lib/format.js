const TZ = 'Asia/Tashkent';
const f = (opts) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts });
const dFmt = f({ day: '2-digit', month: 'short' });
const tFmt = f({ hour: '2-digit', minute: '2-digit', hour12: false });
const dtFmt = f({ day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

export const fmtDate = (d) => (d ? dFmt.format(new Date(d)) : '—');
export const fmtTime = (d) => (d ? tFmt.format(new Date(d)) : '—');
export const fmtDateTime = (d) => (d ? dtFmt.format(new Date(d)) : '—');

export function fmtWhen(d) {
  const date = new Date(d);
  const now = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(date, now)) return `Today, ${fmtTime(date)}`;
  if (same(date, new Date(now.getTime() + 86400e3))) return `Tomorrow, ${fmtTime(date)}`;
  return fmtDateTime(date);
}

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

const COLORS = ['#4f8ef7', '#7b5cf5', '#1fb67a', '#f08a24', '#e5405a', '#14a3c7', '#c850c0'];
export function avatarColor(name = '') {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

/** <input type="datetime-local"> uchun mahalliy qiymat (YYYY-MM-DDTHH:mm). */
export function toLocalInput(date = new Date()) {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

export function dueInfo(dueAt) {
  if (!dueAt) return { label: 'No due date', late: false };
  const diff = new Date(dueAt).getTime() - Date.now();
  return { label: fmtDateTime(dueAt), late: diff < 0 };
}

export const bandText = (b) => (b === null || b === undefined ? '—' : Number(b).toFixed(1));
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const groupLabel = (g) => (g?.section ? `${g.name} ${g.section}` : g?.name || '');
export const joinUrl = (code) => `${window.location.origin}/join?code=${code}`;

export const HW_TYPE_LABEL = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking', other: 'Other' };
export const SKILL_LABEL = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking' };
