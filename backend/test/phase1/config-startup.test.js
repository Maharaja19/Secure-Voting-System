/**
 * A1 (CORS) and A2 (production session/JWT secrets).
 */
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const request = require('supertest');
const { buildUri, BASE_URI } = require('./helpers');

const BACKEND_DIR = path.resolve(__dirname, '..', '..');

const withEnv = (vars, fn) => {
  const saved = {};
  Object.keys(vars).forEach((k) => { saved[k] = process.env[k]; });
  Object.entries(vars).forEach(([k, v]) => {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  });
  try { return fn(); } finally {
    Object.entries(saved).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    });
  }
};

const security = require('../../security/securityConfig');

describe('A1: CORS allow-list', () => {
  test('production allow-list contains only configured origins (no localhost, no wildcard)', () => {
    const origins = withEnv({
      NODE_ENV: 'production',
      CLIENT_URL: 'https://app.example.test/',
      CORS_ALLOWED_ORIGINS: 'https://admin.example.test, not a url ,ftp://x.test'
    }, () => security.getAllowedOrigins());
    expect(origins).toEqual(['https://app.example.test', 'https://admin.example.test']);
  });

  test('development adds localhost dev origins', () => {
    const origins = withEnv({ NODE_ENV: 'development', CLIENT_URL: undefined, CORS_ALLOWED_ORIGINS: undefined },
      () => security.getAllowedOrigins());
    expect(origins).toEqual(['http://localhost:3000', 'http://127.0.0.1:3000']);
  });

  const makeApp = () => {
    const allowed = ['https://app.example.test'];
    const app = express();
    app.use(cors(security.buildCorsOptions(allowed)));
    app.use(security.rejectUntrustedOrigins(allowed));
    app.get('/ping', (req, res) => res.json({ ok: true }));
    app.post('/ping', (req, res) => res.json({ ok: true }));
    return app;
  };

  test('allowed origin receives credentialed CORS headers', async () => {
    const res = await request(makeApp()).get('/ping').set('Origin', 'https://app.example.test');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://app.example.test');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  test('unknown origin is rejected and gets no CORS/credential headers', async () => {
    for (const origin of ['https://evil.example', 'http://localhost:3000', 'null', 'https://app.example.test.evil.example']) {
      const res = await request(makeApp()).post('/ping').set('Origin', origin);
      expect(res.status).toBe(403);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    }
  });

  test('preflight from unknown origin gets no allow headers', async () => {
    const res = await request(makeApp())
      .options('/ping')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('request without Origin (server-to-server / health check) proceeds without CORS headers', async () => {
    const res = await request(makeApp()).get('/ping');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('A2: secrets policy', () => {
  test('production rejects missing, short and placeholder SESSION_SECRET', () => {
    for (const value of [undefined, '', 'short', 'fallback_secret_key', 'replace-with-long-random-string-min-32-chars']) {
      expect(() => withEnv({ NODE_ENV: 'production', SESSION_SECRET: value }, () => security.getSessionSecret()))
        .toThrow(/SESSION_SECRET must be set/);
    }
  });

  test('production accepts a strong SESSION_SECRET', () => {
    const strong = crypto.randomBytes(32).toString('hex');
    expect(withEnv({ NODE_ENV: 'production', SESSION_SECRET: strong }, () => security.getSessionSecret())).toBe(strong);
  });

  test('development without SESSION_SECRET uses a random per-process secret (never the old fallback)', () => {
    const a = withEnv({ NODE_ENV: 'development', SESSION_SECRET: undefined }, () => security.getSessionSecret());
    const b = withEnv({ NODE_ENV: 'development', SESSION_SECRET: undefined }, () => security.getSessionSecret());
    expect(a).not.toBe('fallback_secret_key');
    expect(a.length).toBeGreaterThanOrEqual(64);
    expect(a).not.toBe(b);
  });

  test('error message never contains the secret value', () => {
    const weak = 'weak-secret-value-123';
    try {
      withEnv({ NODE_ENV: 'production', SESSION_SECRET: weak }, () => security.getSessionSecret());
    } catch (e) {
      expect(e.message).not.toContain(weak);
    }
  });

  test('production rejects weak JWT_SECRET', () => {
    expect(() => withEnv({ NODE_ENV: 'production', JWT_SECRET: 'abc' }, () => security.assertJwtSecretStrength()))
      .toThrow(/JWT_SECRET/);
  });
});

/* ---------- real process startup in production mode ---------- */

const productionEnv = (overrides) => ({
  ...process.env,
  NODE_ENV: 'production',
  PORT: '0',
  MONGO_URI: buildUri(BASE_URI, `svp_phase1_test_startup_${Date.now()}`),
  JWT_SECRET: crypto.randomBytes(32).toString('hex'),
  SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
  FACE_ENCODING_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
  FACE_RECOGNITION_API_URL: 'http://127.0.0.1:59999',
  ML_SERVICE_TOKEN: crypto.randomBytes(32).toString('hex'),
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_CALLBACK_URL: 'https://app.example.test/api/auth/google/callback',
  CLIENT_URL: 'https://app.example.test',
  CORS_ALLOWED_ORIGINS: '',
  REDIS_ENABLED: 'false',
  ...overrides
});

const runUntil = (env, { script = ['-e', "require('./server')"], waitFor, timeoutMs = 20000 } = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, script, { cwd: BACKEND_DIR, env });
    let out = '';
    const finish = (result) => { clearTimeout(timer); child.kill(); resolve({ ...result, out }); };
    const timer = setTimeout(() => finish({ timedOut: true }), timeoutMs);
    const onData = (d) => {
      out += d.toString();
      if (waitFor) {
        const m = out.match(waitFor);
        if (m) finish({ match: m });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('exit', (code) => { clearTimeout(timer); resolve({ code, out }); });
  });

const httpGet = (port, pathName, headers = {}) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: pathName, headers }, (res) => {
    let body = '';
    res.on('data', (c) => { body += c; });
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
  }).on('error', reject);
});

describe('A2: production startup', () => {
  jest.setTimeout(60000);

  test('fails to start when SESSION_SECRET is missing (empty)', async () => {
    const r = await runUntil(productionEnv({ SESSION_SECRET: '' }));
    expect(r.code).not.toBe(0);
    expect(r.out).toMatch(/SESSION_SECRET must be set/);
  });

  test('fails to start when SESSION_SECRET is the old fallback value', async () => {
    const r = await runUntil(productionEnv({ SESSION_SECRET: 'fallback_secret_key' }));
    expect(r.code).not.toBe(0);
    expect(r.out).toMatch(/SESSION_SECRET must be set/);
    expect(r.out).not.toContain('fallback_secret_key');
  });

  test('fails to start with a weak or non-hex biometric key (no weak-key fallback)', async () => {
    for (const key of ['a'.repeat(32), 'short', 'z'.repeat(64)]) {
      const r = await runUntil(productionEnv({ FACE_ENCODING_ENCRYPTION_KEY: key }));
      expect(r.code).not.toBe(0);
      expect(r.out).toMatch(/64 hexadecimal characters/);
      expect(r.out).not.toContain(key.length > 8 ? key : '\u0000');
    }
  });

  test('fails to start without the ML service token', async () => {
    const r = await runUntil(productionEnv({ ML_SERVICE_TOKEN: '' }));
    expect(r.code).not.toBe(0);
    expect(r.out).toMatch(/ML_SERVICE_TOKEN/);
  });

  test('fails to start without the biometric encryption key', async () => {
    const r = await runUntil(productionEnv({ FACE_ENCODING_ENCRYPTION_KEY: '' }));
    expect(r.code).not.toBe(0);
    expect(r.out).toMatch(/FACE_ENCODING_ENCRYPTION_KEY/);
  });

  test('starts with valid configuration, serves health checks and enforces CORS; secrets are not printed', async () => {
    const env = productionEnv({ PORT: String(40000 + Math.floor(Math.random() * 20000)) });
    const child = spawn(process.execPath, ['server.js'], { cwd: BACKEND_DIR, env });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    try {
      const started = Date.now();
      while (!/Server running on port/.test(out) && Date.now() - started < 20000) {
        await new Promise((r) => setTimeout(r, 200));
      }
      expect(out).toMatch(/Server running on port/);
      const health = await httpGet(env.PORT, '/api/health');
      expect(health.status).toBe(200);
      const evil = await httpGet(env.PORT, '/api/health', { Origin: 'https://evil.example' });
      expect(evil.status).toBe(403);
      expect(evil.headers['access-control-allow-origin']).toBeUndefined();
      const good = await httpGet(env.PORT, '/api/health', { Origin: 'https://app.example.test' });
      expect(good.status).toBe(200);
      expect(good.headers['access-control-allow-origin']).toBe('https://app.example.test');
      // The public /ml/ proxy and /reports static route are gone.
      const reports = await httpGet(env.PORT, '/reports/anything.pdf');
      expect(reports.status).toBe(404);
      for (const secret of [env.SESSION_SECRET, env.JWT_SECRET, env.FACE_ENCODING_ENCRYPTION_KEY, env.MONGO_URI, env.ML_SERVICE_TOKEN]) {
        expect(out).not.toContain(secret);
      }
    } finally {
      child.kill();
    }
  });
});
