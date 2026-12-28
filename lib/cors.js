// Same-origin SPA and the Android WebView do not need a wildcard CORS policy.
// Reflect only this deployment's origin (and localhost during development). Never send "*".

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

function hostnameOf(value) {
  return String(value || '').replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].toLowerCase();
}

export function allowedOrigin(origin, req) {
  if (!origin || typeof origin !== 'string') return '';
  let url;
  try { url = new URL(origin); } catch { return ''; }
  if (url.origin !== origin || url.username || url.password) return '';

  const host = url.hostname.toLowerCase();
  if (LOCAL_HOSTS.has(host)) {
    return url.protocol === 'http:' || url.protocol === 'https:' ? origin : '';
  }
  if (url.protocol !== 'https:' || url.port) return '';

  const reqHost = hostnameOf(req?.headers?.['x-forwarded-host'] || req?.headers?.host);
  const allowed = new Set([
    'hw-statista.vercel.app',
    hostnameOf(process.env.VERCEL_PROJECT_PRODUCTION_URL),
    hostnameOf(process.env.VERCEL_URL),
    reqHost,
  ].filter(Boolean));
  return allowed.has(host) ? origin : '';
}

export function applyCors(req, res) {
  const origin = String(req.headers?.origin || '');
  const allow = allowedOrigin(origin, req);
  res.setHeader('Vary', 'Origin');
  if (!allow) return '';
  res.setHeader('Access-Control-Allow-Origin', allow);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Room-Token');
  res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,OPTIONS');
  return allow;
}
