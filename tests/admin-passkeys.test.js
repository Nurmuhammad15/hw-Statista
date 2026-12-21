import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  query,
  tx,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} = vi.hoisted(() => ({
  query: vi.fn(),
  tx: vi.fn(),
  generateAuthenticationOptions: vi.fn(),
  generateRegistrationOptions: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
  verifyRegistrationResponse: vi.fn(),
}));

vi.mock('../lib/db.js', () => ({ query, tx }));
vi.mock('@simplewebauthn/server', () => ({
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
}));

import { hashSecret, verifyToken } from '../lib/auth-core.js';
import {
  beginAdminPasswordLogin,
  beginAdminPasskeyAdd,
  beginAdminPasskeyBootstrap,
  beginAdminPasskeyLogin,
  finishAdminPasskeyAddAuthorization,
  finishAdminPasskeyLogin,
  finishAdminPasskeyRegistration,
} from '../lib/admin-passkeys.js';

const password = 'a-secure-test-password';
const setupToken = 'A'.repeat(43);
const challengeRow = {
  id: 'challenge-id',
  challenge: 'test-challenge',
  origin: 'http://localhost:5173',
  rp_id: 'localhost',
};

describe('admin passkey bootstrap', () => {
  let challengeUsed;
  let activeChallenge;
  const storedCredential = {
    credential_id: 'credential-id',
    public_key: Buffer.from([1, 2, 3]),
    counter: '2',
    transports: ['internal'],
  };
  const res = { setHeader: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ADMIN_LOGIN = 'admin';
    process.env.ADMIN_PASSWORD_HASH = hashSecret(password);
    process.env.ADMIN_PASSKEY_SETUP_TOKEN = setupToken;
    process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';
    process.env.NODE_ENV = 'test';
    delete process.env.VERCEL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
    challengeUsed = false;
    activeChallenge = challengeRow;

    generateAuthenticationOptions.mockResolvedValue({ challenge: 'login-challenge' });
    generateRegistrationOptions.mockResolvedValue({ challenge: challengeRow.challenge });
    verifyAuthenticationResponse.mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 3, credentialBackedUp: true },
    });
    verifyRegistrationResponse.mockResolvedValue({
      verified: true,
      registrationInfo: {
        credential: {
          id: 'credential-id',
          publicKey: new Uint8Array([1, 2, 3]),
          counter: 0,
          transports: ['internal'],
        },
        credentialDeviceType: 'multiDevice',
        credentialBackedUp: true,
      },
    });
    query.mockImplementation(async (sql, params = []) => {
      if (sql.includes('count(*) FILTER')) return { rows: [{ mine: 0, total: 0 }] };
      if (sql.includes('FROM admin_passkey_state')) return { rows: [{ bootstrap_completed_at: null, has_credentials: false }] };
      if (sql.includes('FROM admin_passkeys ORDER BY')) return { rows: [storedCredential] };
      if (sql.includes('FROM admin_passkeys WHERE credential_id')) return { rows: [storedCredential] };
      if (sql.includes('UPDATE admin_trusted_devices')) {
        return { rows: [{ expires_at: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000) }] };
      }
      if (sql.includes('INSERT INTO admin_trusted_devices')) {
        return { rows: [{ expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }] };
      }
      if (sql.startsWith('INSERT INTO admin_passkey_challenges')) {
        activeChallenge = {
          id: params[0],
          challenge: params[1],
          origin: params[4],
          rp_id: params[5],
        };
        return { rows: [] };
      }
      if (sql.startsWith('UPDATE admin_passkey_challenges')) {
        if (challengeUsed) return { rows: [] };
        challengeUsed = true;
        return { rows: [activeChallenge] };
      }
      return { rows: [] };
    });
    tx.mockImplementation((fn) => fn({
      query: vi.fn(async (sql) => {
        if (sql.includes('SELECT bootstrap_completed_at')) return { rows: [{ bootstrap_completed_at: null }] };
        if (sql.includes('SELECT EXISTS')) return { rows: [{ has_credentials: false }] };
        return { rows: [] };
      }),
    }));
  });

  it('requires passkey verification without a trusted browser and rotates valid trust cookies', async () => {
    const emptyReq = { headers: { origin: 'http://localhost:5173', 'x-forwarded-for': '127.0.0.1' } };
    await expect(beginAdminPasswordLogin(emptyReq, res, { login: 'admin', password }))
      .rejects.toMatchObject({ status: 428, extra: { requiresPasskey: true } });

    const req = {
      headers: {
        origin: 'http://localhost:5173',
        'x-forwarded-for': '127.0.0.1',
        cookie: `statista_admin_trust=${'A'.repeat(43)}`,
      },
    };
    const result = await beginAdminPasswordLogin(req, res, { login: 'admin', password });
    expect(result.user).toMatchObject({ role: 'admin', login: 'admin' });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE admin_trusted_devices'),
      expect.arrayContaining([expect.any(String), expect.any(String)]),
    );
    expect(res.setHeader).toHaveBeenCalledWith('Set-Cookie', expect.stringContaining('HttpOnly'));
    expect(res.setHeader).toHaveBeenCalledWith('Set-Cookie', expect.stringContaining('SameSite=Strict'));
  });

  it('requires the password and verifies a single-use passkey assertion', async () => {
    const req = { headers: { origin: 'http://localhost:5173', 'x-forwarded-for': '127.0.0.1' } };
    const started = await beginAdminPasskeyLogin(req, { login: 'admin', password });

    expect(started.options.challenge).toBe('login-challenge');
    expect(generateAuthenticationOptions).toHaveBeenCalledWith(expect.objectContaining({
      rpID: 'localhost',
      userVerification: 'required',
    }));

    const result = await finishAdminPasskeyLogin(req, res, {
      flow: started.flow,
      response: { id: 'credential-id' },
    });
    expect(result.user).toMatchObject({ role: 'admin', login: 'admin' });
    expect(verifyAuthenticationResponse).toHaveBeenCalledWith(expect.objectContaining({
      expectedChallenge: 'login-challenge',
      expectedOrigin: challengeRow.origin,
      expectedRPID: challengeRow.rp_id,
      credential: expect.objectContaining({ id: 'credential-id', counter: 2 }),
      requireUserVerification: true,
    }));
    expect(query).toHaveBeenCalledWith(expect.stringContaining('UPDATE admin_passkeys SET counter'), [3, true, 'credential-id']);
    expect(res.setHeader).toHaveBeenCalledWith('Set-Cookie', expect.stringContaining('Max-Age=604800'));
  });

  it('requires a current passkey before enrolling another passkey', async () => {
    const req = { headers: { origin: 'http://localhost:5173', 'x-forwarded-for': '127.0.0.1' } };
    const started = await beginAdminPasskeyAdd(req);
    expect(generateAuthenticationOptions).toHaveBeenCalledWith(expect.objectContaining({
      allowCredentials: [{ id: 'credential-id', transports: ['internal'] }],
      userVerification: 'required',
    }));

    const registration = await finishAdminPasskeyAddAuthorization(req, {
      flow: started.flow,
      response: { id: 'credential-id' },
    });
    expect(registration.options.challenge).toBe(challengeRow.challenge);
    expect(generateRegistrationOptions).toHaveBeenCalledWith(expect.objectContaining({
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    }));
    expect(verifyAuthenticationResponse).toHaveBeenCalledWith(expect.objectContaining({
      expectedChallenge: 'login-challenge',
      requireUserVerification: true,
    }));
  });

  it('registers the first passkey and rejects reuse of its one-time challenge', async () => {
    const req = { headers: { origin: 'http://localhost:5173', 'x-forwarded-for': '127.0.0.1' } };
    process.env.VERCEL = '1';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'hw-statista.vercel.app';
    process.env.VERCEL_URL = 'preview-deployment.vercel.app';
    await expect(beginAdminPasskeyBootstrap({
      headers: { origin: 'https://preview-deployment.vercel.app', 'x-forwarded-for': '127.0.0.1' },
    }, { login: 'admin', password, setupToken })).rejects.toMatchObject({ status: 403 });
    delete process.env.VERCEL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;

    await expect(beginAdminPasskeyBootstrap({
      headers: { origin: 'https://attacker.example', 'x-forwarded-for': '127.0.0.1' },
    }, { login: 'admin', password, setupToken })).rejects.toMatchObject({ status: 403 });

    const started = await beginAdminPasskeyBootstrap(req, { login: 'admin', password, setupToken });

    expect(started.options.challenge).toBe(challengeRow.challenge);
    expect(generateRegistrationOptions).toHaveBeenCalledWith(expect.objectContaining({
      rpID: 'localhost',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    }));

    const result = await finishAdminPasskeyRegistration(req, res, {
      flow: started.flow,
      response: { id: 'credential-id' },
    }, 'bootstrap');
    expect(result.user).toMatchObject({ role: 'admin', login: 'admin' });
    expect(verifyToken(result.session, 'session')).toMatchObject({ role: 'admin', fp: expect.any(String) });
    expect(res.setHeader).toHaveBeenCalledWith('Set-Cookie', expect.stringContaining('Max-Age=604800'));
    expect(verifyRegistrationResponse).toHaveBeenCalledWith(expect.objectContaining({
      expectedChallenge: challengeRow.challenge,
      expectedOrigin: challengeRow.origin,
      expectedRPID: challengeRow.rp_id,
      requireUserVerification: true,
    }));

    await expect(finishAdminPasskeyRegistration(req, res, {
      flow: started.flow,
      response: { id: 'credential-id' },
    }, 'bootstrap')).rejects.toMatchObject({ status: 401 });
  });
});
