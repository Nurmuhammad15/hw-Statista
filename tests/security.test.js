import { readFileSync } from 'node:fs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { id, httpsUrl, fileIdFromUrl } from '../lib/http.js';
import { allowedOrigin } from '../lib/cors.js';

describe('input validation helpers', () => {
  it('accepts only positive integer IDs', () => {
    expect(id(12)).toBe(12);
    expect(id('12')).toBe(12);
    expect(id(0)).toBe(null);
    expect(id(-3)).toBe(null);
    expect(id('1.5')).toBe(null);
    expect(id('abc')).toBe(null);
    expect(id('12abc')).toBe(null);
    expect(id(NaN)).toBe(null);
  });

  it('allows only https links and internal file URLs', () => {
    expect(httpsUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(httpsUrl('http://example.com/a')).toBe('');
    expect(httpsUrl('javascript:alert(1)')).toBe('');
    expect(fileIdFromUrl('/api/files?action=get&id=abcd1234efgh5678ijkl9012')).toBe('abcd1234efgh5678ijkl9012');
    expect(fileIdFromUrl('/api/files?action=get&id=../etc')).toBe('');
  });
});

describe('CORS allow-list', () => {
  it('never reflects a foreign origin', () => {
    const req = { headers: { host: 'hw-statista.vercel.app' } };
    expect(allowedOrigin('https://hw-statista.vercel.app', req)).toBe('https://hw-statista.vercel.app');
    expect(allowedOrigin('https://evil.example', req)).toBe('');
    expect(allowedOrigin('http://hw-statista.vercel.app', req)).toBe('');
  });
});

describe('public site files', () => {
  it('ships SEO, PWA and crawler files instead of the SPA shell', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain('name="description"');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('rel="manifest"');
    expect(html).toContain('/theme-init.js');
    expect(JSON.parse(readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8')).name).toMatch(/Statista/);
    expect(readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8')).toContain('Sitemap:');
    expect(readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8')).toContain('<urlset');
    const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
    const assetHeaders = vercel.headers.find((h) => h.source === '/assets/(.*)');
    expect(assetHeaders.headers).toEqual(expect.arrayContaining([
      { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
    ]));
    expect(JSON.stringify(vercel)).not.toContain('Access-Control-Allow-Origin');
  });
});

describe('health endpoint', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.DATABASE_URL = 'postgresql://example';
    process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';
  });

  it('returns a minimal status and hides configuration flags', async () => {
    vi.doMock('../lib/db.js', () => ({ query: async () => ({ rows: [{ ok: 1 }] }) }));
    const { default: health } = await import('../lib/handlers/health.js');
    const res = {
      headers: {},
      statusCode: 200,
      setHeader(k, v) { this.headers[k] = v; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    await health({ method: 'GET' }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true, status: 'ok' });
    expect(JSON.stringify(res.body)).not.toMatch(/database_url_set|session_secret_ok|own_schema|statista/);
  });
});
