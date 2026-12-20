// Time-based one-time passwords (RFC 6238), compatible with Google Authenticator, Microsoft Authenticator, Authy, 1Password…
import { createHmac, randomBytes } from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newTotpSecret() {
  let bits = '';
  for (const byte of randomBytes(20)) bits += byte.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

function b32decode(s) {
  let bits = '';
  for (const c of String(s).toUpperCase()) {
    const v = B32.indexOf(c);
    if (v >= 0) bits += v.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function hotp(key, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', key).update(buf).digest();
  const o = h[19] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

/** Returns the matched 30-second step number (allows ±1 step of clock drift) or null. */
export function verifyTotp(secret, code, now = Date.now(), window = 1) {
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c) || !secret) return null;
  const key = b32decode(secret);
  const step = Math.floor(now / 30000);
  for (let i = 0; i <= window * 2; i++) {
    const d = i === 0 ? 0 : i % 2 ? -Math.ceil(i / 2) : i / 2;
    if (hotp(key, step + d) === c) return step + d;
  }
  return null;
}

export const otpauthUri = (secret, account, issuer = 'Statista') =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;

/** Current code for a secret (used by tests). */
export const generateTotp = (secret, now = Date.now()) => hotp(b32decode(secret), Math.floor(now / 30000));

// exported for tests
export const _hotp = (secretAscii, counter) => hotp(Buffer.from(secretAscii), counter);
