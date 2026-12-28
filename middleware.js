// Override Vercel's default Access-Control-Allow-Origin: * on static files.
// Reflect the request Origin only when it belongs to this deployment.
import { next } from '@vercel/functions';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

function hostnameOf(value) {
  return String(value || '').replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].toLowerCase();
}

function allowedOrigin(origin, request) {
  if (!origin) return '';
  let url;
  try { url = new URL(origin); } catch { return ''; }
  if (url.origin !== origin || url.username || url.password) return '';
  const host = url.hostname.toLowerCase();
  if (LOCAL_HOSTS.has(host)) return url.protocol === 'http:' || url.protocol === 'https:' ? origin : '';
  if (url.protocol !== 'https:' || url.port) return '';
  const reqHost = new URL(request.url).hostname.toLowerCase();
  const allowed = new Set([
    'hw-statista.vercel.app',
    hostnameOf(process.env.VERCEL_PROJECT_PRODUCTION_URL),
    hostnameOf(process.env.VERCEL_URL),
    reqHost,
  ].filter(Boolean));
  return allowed.has(host) ? origin : '';
}

export default function middleware(request) {
  const allow = allowedOrigin(request.headers.get('origin') || '', request);
  if (request.method === 'OPTIONS') {
    const headers = { Vary: 'Origin' };
    if (allow) {
      headers['Access-Control-Allow-Origin'] = allow;
      headers['Access-Control-Allow-Credentials'] = 'true';
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type, X-Room-Token';
      headers['Access-Control-Allow-Methods'] = 'GET,HEAD,POST,OPTIONS';
      return new Response(null, { status: 204, headers });
    }
    return new Response(null, { status: 403, headers });
  }

  const response = next();
  response.headers.set('Vary', 'Origin');
  if (allow) {
    response.headers.set('Access-Control-Allow-Origin', allow);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
  } else {
    // Replace the platform wildcard. Browsers only honour ACAO when it matches the caller.
    response.headers.set('Access-Control-Allow-Origin', 'https://hw-statista.vercel.app');
  }
  return response;
}

export const config = { matcher: '/:path*' };
