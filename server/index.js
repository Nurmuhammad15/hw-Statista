// Lokal / Railway uchun server: dist/ ni tarqatadi va api/*.js ni Vercel funksiyalari kabi ishga tushiradi.
// Vercel'da bu fayl ISHLATILMAYDI (api/ papkasi to'g'ridan-to'g'ri funksiyaga aylanadi).
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.map': 'application/json',
};
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self)',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const cache = {};
const load = async (name) => (cache[name] ??= (await import(`../api/${name}.js`)).default);

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  Object.entries(SECURITY).forEach(([k, v]) => res.setHeader(k, v));

  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5).replace(/\/$/, '');
    if (!/^[a-z-]+$/.test(name) || !existsSync(join(root, 'api', `${name}.js`))) { res.statusCode = 404; return res.end(); }
    req.query = Object.fromEntries(url.searchParams);
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    try {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 5_000_000) { res.statusCode = 413; return res.end(); }
      }
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
      return await (await load(name))(req, res);
    } catch (e) {
      console.error(e);
      if (!res.writableEnded) { res.statusCode = 500; res.end(); }
      return undefined;
    }
  }

  // Statik fayllar (production build) + SPA fallback
  let file = normalize(join(dist, url.pathname));
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  if (!existsSync(file)) { res.statusCode = 404; return res.end('dist/ topilmadi: avval `npm run build`'); }
  res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream');
  if (file.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  return res.end(readFileSync(file));
}).listen(process.env.PORT || 3001, '0.0.0.0', () => console.log(`Statista server: http://localhost:${process.env.PORT || 3001}`));
