// The administrator account lives ONLY in server environment variables (never in the database or the repository):
//   ADMIN_LOGIN, ADMIN_PASSWORD_HASH (scrypt hash, not the password), ADMIN_PASSKEY_SETUP_TOKEN (one-time enrollment),
//   ADMIN_NAME (optional), ADMIN_ALLOWED_IPS (optional, comma-separated).
// Generate the values with:  npm run admin:setup
import { sha256 } from './auth-core.js';

const HASH_RE = /^[0-9a-f]{32}:[0-9a-f]{64}$/;

export function adminConfig() {
  const login = String(process.env.ADMIN_LOGIN || '').trim();
  const hash = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
  const setupToken = String(process.env.ADMIN_PASSKEY_SETUP_TOKEN || '').trim();
  const configured = login.length >= 3 && HASH_RE.test(hash);
  return {
    configured, login, hash, setupToken,
    name: String(process.env.ADMIN_NAME || '').trim() || login,
    // Changing the password or username immediately invalidates existing admin sessions.
    fp: configured ? sha256(`${login.toLowerCase()}|${hash}`).slice(0, 16) : '',
    allowedIps: String(process.env.ADMIN_ALLOWED_IPS || '').split(',').map((s) => s.trim()).filter(Boolean),
  };
}

export const ipAllowed = (cfg, ip) => !cfg.allowedIps.length || cfg.allowedIps.includes(ip);
