// The administrator account lives ONLY in server environment variables (never in the database or the repository):
//   ADMIN_LOGIN, ADMIN_PASSWORD_HASH (scrypt hash, not the password), ADMIN_TOTP_SECRET (two-step verification, required),
//   ADMIN_NAME (optional), ADMIN_ALLOWED_IPS (optional, comma-separated).
// Generate the values with:  npm run admin:setup
import { sha256 } from './auth-core.js';

const HASH_RE = /^[0-9a-f]{32}:[0-9a-f]{64}$/;
const B32_RE = /^[A-Z2-7]{16,}$/;

export function adminConfig() {
  const login = String(process.env.ADMIN_LOGIN || '').trim();
  const hash = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
  const totp = String(process.env.ADMIN_TOTP_SECRET || '').replace(/[\s=-]/g, '').toUpperCase();
  const configured = login.length >= 3 && HASH_RE.test(hash) && B32_RE.test(totp);
  return {
    configured, login, hash, totp,
    name: String(process.env.ADMIN_NAME || '').trim() || login,
    // Changes whenever the password hash or the 2FA secret changes -> all existing admin sessions stop working.
    fp: configured ? sha256(`${hash}|${totp}`).slice(0, 16) : '',
    allowedIps: String(process.env.ADMIN_ALLOWED_IPS || '').split(',').map((s) => s.trim()).filter(Boolean),
  };
}

export const ipAllowed = (cfg, ip) => !cfg.allowedIps.length || cfg.allowedIps.includes(ip);

/** Automated-test switch (wider code window, no replay check). Ignored on Vercel / in production. */
export const testMode = () =>
  process.env.ADMIN_TOTP_TEST_MODE === '1' && !process.env.VERCEL && process.env.NODE_ENV !== 'production';
