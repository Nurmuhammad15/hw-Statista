import { getToken } from './session';

/** 'Mr.Abbos' -> 'Mr. Abbos' (faqat ism maydonlarida). */
const tidyName = (k, v) => (/^(name|from|teacherName)$/.test(k) && typeof v === 'string' ? v.replace(/^(Mr|Mrs|Ms|Dr)\.(?=\S)/, '$1. ') : v);

export class ApiError extends Error {
  constructor(status, message, data = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

const qs = (action, query) => {
  const p = new URLSearchParams();
  if (action) p.set('action', action);
  Object.entries(query || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Past darajadagi so'rov. `headers` orqali xona tokeni ham yuboriladi. */
export async function request(file, action, { method = 'GET', query, body, headers = {}, auth = true, signal } = {}) {
  const token = auth ? getToken() : '';
  let res;
  try {
    res = await fetch(`/api/${file}${qs(action, query)}`, {
      method,
      signal,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, 'No internet connection. Please try again.');
  }
  let data = {};
  try { data = JSON.parse(JSON.stringify(await res.json()), tidyName); } catch { /* bo'sh javob */ }
  if (!res.ok || data.ok === false) {
    if (res.status === 401 && token && auth && !data.needPassword) onUnauthorized();
    throw new ApiError(res.status, data.msg || 'Something went wrong', data);
  }
  return data;
}

export const api = {
  get: (file, action, query) => request(file, action, { query }),
  post: (file, action, body = {}) => request(file, action, { method: 'POST', body }),
};
