import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { timingSafeEqual } from 'node:crypto';
import { query, tx } from './db.js';
import { fail } from './http.js';
import { randomId, sha256, signToken, verifyToken, verifySecret } from './auth-core.js';
import { adminConfig, ipAllowed } from './admin-config.js';
import { signSession } from './auth.js';
import { ipOf } from './ip.js';
import { checkAdminThrottle, recordFailure } from './throttle.js';

const FLOW_TTL = 5 * 60 * 1000;
const TRUSTED_DEVICE_TTL = 7 * 24 * 60 * 60 * 1000;
const TRUSTED_DEVICE_COOKIE = 'statista_admin_trust';
const USER_ID = Buffer.from('statista-admin');
const TOKEN_RE = /^[A-Za-z0-9_-]{32,}$/;
const safeEqual = (a, b) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

function webAuthnContext(req) {
  const rawOrigin = String(req.headers.origin || '');
  let url;
  try {
    url = new URL(rawOrigin);
  } catch {
    fail(403, 'Passkeys require a valid website origin');
  }
  if (url.origin !== rawOrigin || url.username || url.password) fail(403, 'Passkeys require a valid website origin');

  const hostname = url.hostname.toLowerCase();
  if (process.env.VERCEL) {
    if (url.protocol !== 'https:') fail(403, 'Passkeys require a secure connection');
    if (url.port) fail(403, 'Passkeys are not enabled for this website address');
    const allowedHosts = [
      process.env.VERCEL_PROJECT_PRODUCTION_URL,
      'hw-statista.vercel.app',
    ].filter(Boolean).map((host) => String(host).replace(/^https?:\/\//i, '').split('/')[0].toLowerCase());
    if (!allowedHosts.includes(hostname)) fail(403, 'Passkeys are not enabled for this website address');
  } else if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(hostname)) {
    fail(403, 'Passkeys are not enabled for this website address');
  }

  return { origin: url.origin, rpID: hostname };
}

function cookieValue(req, name) {
  const cookies = String(req.headers.cookie || '').split(';');
  for (const cookie of cookies) {
    const [key, ...value] = cookie.trim().split('=');
    if (key === name) return value.join('=');
  }
  return '';
}

function setTrustedDeviceCookie(req, res, token, maxAge = TRUSTED_DEVICE_TTL) {
  const secure = process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https';
  const attributes = [
    `${TRUSTED_DEVICE_COOKIE}=${token}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/api/auth',
    `Max-Age=${Math.max(0, Math.floor(maxAge / 1000))}`,
  ];
  if (secure) attributes.push('Secure');
  res.setHeader('Set-Cookie', attributes.join('; '));
}

async function trustDevice(req, res) {
  const token = randomId() + randomId() + randomId();
  await query('DELETE FROM admin_trusted_devices WHERE expires_at < now()');
  await query(
    `INSERT INTO admin_trusted_devices(token_hash, expires_at)
     VALUES ($1, now() + interval '7 days')
     RETURNING expires_at`,
    [sha256(token)],
  );
  setTrustedDeviceCookie(req, res, token);
}

const validAdminRequest = (req) => {
  const cfg = adminConfig();
  if (!cfg.configured) fail(503, 'Admin sign-in is not configured on the server');
  if (!ipAllowed(cfg, ipOf(req))) fail(403, 'Admin sign-in is not allowed from this network');
  return cfg;
};

async function checkPassword(req, body, cfg) {
  await checkAdminThrottle(req);
  const login = String(body.login || '').trim().toLowerCase().slice(0, 60);
  const password = String(body.password || '').slice(0, 200);
  const validLogin = safeEqual(login, cfg.login.toLowerCase());
  const validPassword = verifySecret(password, cfg.hash);
  if (!validLogin || !validPassword) {
    await recordFailure(req, 'admin');
    fail(401, 'Incorrect username or password');
  }
}

async function startChallenge(req, cfg, kind, options) {
  const context = webAuthnContext(req);
  const id = randomId();
  await query(`DELETE FROM admin_passkey_challenges WHERE expires_at < now() OR created_at < now() - interval '1 day'`);
  await query(
    `INSERT INTO admin_passkey_challenges(id, challenge, kind, ip, origin, rp_id, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,now() + interval '5 minutes')`,
    [id, options.challenge, kind, ipOf(req), context.origin, context.rpID],
  );
  return {
    options,
    flow: signToken({ typ: 'admin-passkey-flow', cid: id, mode: kind, fp: cfg.fp }, FLOW_TTL),
  };
}

async function loadChallenge(req, body, cfg, kind) {
  const flow = verifyToken(String(body.flow || '').slice(0, 4096), 'admin-passkey-flow');
  if (!flow || flow.mode !== kind || flow.fp !== cfg.fp) fail(401, 'Passkey request expired. Please try again.');
  const context = webAuthnContext(req);
  const { rows: [challenge] } = await query(
    `UPDATE admin_passkey_challenges
        SET used_at=now()
      WHERE id=$1 AND kind=$2 AND ip=$3 AND origin=$4 AND rp_id=$5
        AND expires_at > now() AND used_at IS NULL
      RETURNING id, challenge, origin, rp_id`,
    [flow.cid, kind, ipOf(req), context.origin, context.rpID],
  );
  if (!challenge) fail(401, 'Passkey request expired. Please try again.');
  return challenge;
}

const getCredentials = async () => {
  const { rows } = await query(
    `SELECT credential_id, public_key, counter, transports
       FROM admin_passkeys ORDER BY created_at`,
  );
  return rows;
};

const adminUser = (cfg) => ({ role: 'admin', id: 0, name: cfg.name, login: cfg.login });
const createAdminSession = (cfg) => signSession(adminUser(cfg), { fp: cfg.fp });

export async function beginAdminPasskeyLogin(req, body) {
  const cfg = validAdminRequest(req);
  await checkPassword(req, body, cfg);
  const credentials = await getCredentials();
  if (!credentials.length) fail(409, 'Admin passkey is not set up yet. Enter the one-time setup secret.');
  const options = await generateAuthenticationOptions({
    rpID: webAuthnContext(req).rpID,
    allowCredentials: credentials.map((credential) => ({
      id: credential.credential_id,
      transports: credential.transports || [],
    })),
    userVerification: 'required',
  });
  return startChallenge(req, cfg, 'login', options);
}

export async function beginAdminPasswordLogin(req, res, body) {
  const cfg = validAdminRequest(req);
  webAuthnContext(req);
  await checkPassword(req, body, cfg);
  const token = cookieValue(req, TRUSTED_DEVICE_COOKIE);
  if (!TOKEN_RE.test(token)) fail(428, 'Weekly passkey verification is required', { requiresPasskey: true });

  const nextToken = randomId() + randomId() + randomId();
  const { rows: [device] } = await query(
    `UPDATE admin_trusted_devices
        SET token_hash=$1, last_used_at=now()
      WHERE token_hash=$2 AND expires_at > now()
      RETURNING expires_at`,
    [sha256(nextToken), sha256(token)],
  );
  if (!device) fail(428, 'Weekly passkey verification is required', { requiresPasskey: true });

  const remaining = new Date(device.expires_at).getTime() - Date.now();
  setTrustedDeviceCookie(req, res, nextToken, remaining);
  return { session: createAdminSession(cfg), user: adminUser(cfg) };
}

export async function finishAdminPasskeyLogin(req, res, body) {
  const cfg = validAdminRequest(req);
  const challenge = await loadChallenge(req, body, cfg, 'login');
  const response = body.response;
  const credentialId = typeof response?.id === 'string' ? response.id : '';
  const { rows: [stored] } = await query(
    `SELECT credential_id, public_key, counter, transports FROM admin_passkeys WHERE credential_id=$1`,
    [credentialId],
  );
  if (!stored) {
    await recordFailure(req, 'admin');
    fail(401, 'Passkey verification failed');
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: challenge.origin,
      expectedRPID: challenge.rp_id,
      credential: {
        id: stored.credential_id,
        publicKey: stored.public_key,
        counter: Number(stored.counter),
        transports: stored.transports || [],
      },
      requireUserVerification: true,
    });
  } catch (error) {
    console.warn('[auth] Admin passkey assertion rejected:', error.message);
    await recordFailure(req, 'admin');
    fail(401, 'Passkey verification failed');
  }
  if (!verification.verified) {
    await recordFailure(req, 'admin');
    fail(401, 'Passkey verification failed');
  }

  await query('UPDATE admin_passkeys SET counter=$1, backed_up=$2 WHERE credential_id=$3',
    [verification.authenticationInfo.newCounter, verification.authenticationInfo.credentialBackedUp, stored.credential_id]);
  await trustDevice(req, res);
  return { session: createAdminSession(cfg), user: adminUser(cfg) };
}

export async function beginAdminPasskeyBootstrap(req, body) {
  const cfg = validAdminRequest(req);
  await checkPassword(req, body, cfg);
  if (!TOKEN_RE.test(cfg.setupToken) || !TOKEN_RE.test(String(body.setupToken || ''))) {
    await recordFailure(req, 'admin');
    fail(401, 'Incorrect username, password or setup secret');
  }
  if (!safeEqual(String(body.setupToken), cfg.setupToken)) {
    await recordFailure(req, 'admin');
    fail(401, 'Incorrect username, password or setup secret');
  }
  const { rows: [state] } = await query(
    `SELECT bootstrap_completed_at,
            EXISTS (SELECT 1 FROM admin_passkeys) AS has_credentials
       FROM admin_passkey_state WHERE id=1`,
  );
  if (state.bootstrap_completed_at || state.has_credentials) fail(409, 'Admin passkey is already set up. Sign in with a passkey.');

  const context = webAuthnContext(req);
  const options = await generateRegistrationOptions({
    rpName: 'Statista',
    rpID: context.rpID,
    userID: USER_ID,
    userName: cfg.login,
    userDisplayName: cfg.name,
    attestationType: 'none',
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    supportedAlgorithmIDs: [-7, -257],
  });
  return startChallenge(req, cfg, 'bootstrap', options);
}

export async function beginAdminPasskeyAdd(req) {
  const cfg = validAdminRequest(req);
  const credentials = await getCredentials();
  if (!credentials.length) fail(409, 'Register an admin passkey before adding a backup');
  const context = webAuthnContext(req);
  const options = await generateAuthenticationOptions({
    rpID: context.rpID,
    allowCredentials: credentials.map((credential) => ({
      id: credential.credential_id,
      transports: credential.transports || [],
    })),
    userVerification: 'required',
  });
  return startChallenge(req, cfg, 'add', options);
}

export async function finishAdminPasskeyAddAuthorization(req, body) {
  const cfg = validAdminRequest(req);
  const challenge = await loadChallenge(req, body, cfg, 'add');
  const credentialId = typeof body.response?.id === 'string' ? body.response.id : '';
  const { rows: [stored] } = await query(
    `SELECT credential_id, public_key, counter, transports FROM admin_passkeys WHERE credential_id=$1`,
    [credentialId],
  );
  if (!stored) {
    await recordFailure(req, 'admin');
    fail(401, 'Passkey verification failed');
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: body.response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: challenge.origin,
      expectedRPID: challenge.rp_id,
      credential: {
        id: stored.credential_id,
        publicKey: stored.public_key,
        counter: Number(stored.counter),
        transports: stored.transports || [],
      },
      requireUserVerification: true,
    });
  } catch (error) {
    console.warn('[auth] Admin passkey reauthentication rejected:', error.message);
    await recordFailure(req, 'admin');
    fail(401, 'Passkey verification failed');
  }
  if (!verification.verified) {
    await recordFailure(req, 'admin');
    fail(401, 'Passkey verification failed');
  }
  await query('UPDATE admin_passkeys SET counter=$1, backed_up=$2 WHERE credential_id=$3',
    [verification.authenticationInfo.newCounter, verification.authenticationInfo.credentialBackedUp, stored.credential_id]);

  const credentials = await getCredentials();
  const options = await generateRegistrationOptions({
    rpName: 'Statista',
    rpID: challenge.rp_id,
    userID: USER_ID,
    userName: cfg.login,
    userDisplayName: cfg.name,
    attestationType: 'none',
    excludeCredentials: credentials.map((credential) => ({
      id: credential.credential_id,
      transports: credential.transports || [],
    })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    supportedAlgorithmIDs: [-7, -257],
  });
  return startChallenge(req, cfg, 'add', options);
}

export async function finishAdminPasskeyRegistration(req, res, body, kind) {
  const cfg = validAdminRequest(req);
  const challenge = await loadChallenge(req, body, cfg, kind);
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: body.response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: challenge.origin,
      expectedRPID: challenge.rp_id,
      requireUserVerification: true,
      supportedAlgorithmIDs: [-7, -257],
    });
  } catch (error) {
    console.warn('[auth] Admin passkey registration rejected:', error.message);
    await recordFailure(req, 'admin');
    fail(401, 'Passkey registration failed');
  }
  if (!verification.verified) {
    await recordFailure(req, 'admin');
    fail(401, 'Passkey registration failed');
  }

  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  try {
    await tx(async (client) => {
      if (kind === 'bootstrap') {
        const { rows: [state] } = await client.query(
          'SELECT bootstrap_completed_at FROM admin_passkey_state WHERE id=1 FOR UPDATE',
        );
        const { rows: [existing] } = await client.query('SELECT EXISTS (SELECT 1 FROM admin_passkeys) AS has_credentials');
        if (state.bootstrap_completed_at || existing.has_credentials) fail(409, 'Admin passkey is already set up. Sign in with a passkey.');
      }

      await client.query(
        `INSERT INTO admin_passkeys(credential_id, public_key, counter, transports, device_type, backed_up)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [credential.id, Buffer.from(credential.publicKey), credential.counter, credential.transports || [], credentialDeviceType, credentialBackedUp],
      );
      if (kind === 'bootstrap') {
        await client.query('UPDATE admin_passkey_state SET bootstrap_completed_at=now() WHERE id=1');
      }
    });
  } catch (error) {
    if (error.code === '23505') fail(409, 'This passkey is already registered');
    throw error;
  }

  if (kind === 'bootstrap') {
    await trustDevice(req, res);
    return { session: createAdminSession(cfg), user: adminUser(cfg) };
  }
  return { added: true };
}

export { TRUSTED_DEVICE_COOKIE };
