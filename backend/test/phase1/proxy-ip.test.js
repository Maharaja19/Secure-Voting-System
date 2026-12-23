/**
 * M4: client IP determination behind CloudFront -> nginx -> Node, and
 * per-IP rate limiting.
 *
 * supertest connects from 127.0.0.1, i.e. it plays the role of nginx (which
 * appends the address it saw to X-Forwarded-For). Addresses are RFC 5737
 * documentation ranges: 198.51.100.0/24 stands in for CloudFront edges,
 * 203.0.113.0/24 for viewers / attackers.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const express = require('express');
const request = require('supertest');
const proxyaddr = require('proxy-addr');
const { buildTrustProxy, isValidIpOrCidr } = require('../../security/securityConfig');
const { rateLimitMiddleware, _resetMemoryStore } = require('../../middleware/redisRateLimit');

const EDGE = '198.51.100.20';
const tmpFiles = [];
const writeJson = (obj) => {
  const f = path.join(os.tmpdir(), `cf-ranges-${process.pid}-${tmpFiles.length}.json`);
  fs.writeFileSync(f, JSON.stringify(obj));
  tmpFiles.push(f);
  return f;
};
afterAll(() => tmpFiles.forEach((f) => { try { fs.unlinkSync(f); } catch { /* ignore */ } }));

const awsFormat = () => writeJson({
  prefixes: [
    { ip_prefix: '198.51.100.0/24', service: 'CLOUDFRONT' },
    { ip_prefix: '203.0.113.0/24', service: 'EC2' } // must be ignored
  ],
  ipv6_prefixes: [{ ipv6_prefix: '2001:db8::/32', service: 'CLOUDFRONT' }]
});

const appWith = (env) => {
  const app = express();
  app.set('trust proxy', buildTrustProxy(env));
  app.get('/ip', (req, res) => res.json({ ip: req.ip }));
  app.post('/limited', rateLimitMiddleware('t', { config: { windowMs: 60000, maxRequests: 3, message: 'slow down' } }),
    (req, res) => res.json({ ok: true }));
  return app;
};
const ipVia = (app, xff) => request(app).get('/ip').set('X-Forwarded-For', xff).then((r) => r.body.ip);

beforeEach(() => _resetMemoryStore());

describe('M4: root cause (default loopback-only trust)', () => {
  test('behind CloudFront every viewer resolves to the edge address', async () => {
    const app = appWith({});
    expect(await ipVia(app, `203.0.113.5, ${EDGE}`)).toBe(EDGE);
    expect(await ipVia(app, `203.0.113.6, ${EDGE}`)).toBe(EDGE);
  });
});

describe('M4: CloudFront ranges trusted', () => {
  const env = () => ({ TRUST_PROXY: 'loopback', TRUST_PROXY_CLOUDFRONT_RANGES_FILE: awsFormat() });

  test('the viewer address appended by CloudFront is used', async () => {
    const app = appWith(env());
    expect(await ipVia(app, `203.0.113.5, ${EDGE}`)).toBe('203.0.113.5');
    expect(await ipVia(app, `203.0.113.6, ${EDGE}`)).toBe('203.0.113.6');
  });

  test('client-supplied X-Forwarded-For entries (left of the viewer) are ignored', async () => {
    const app = appWith(env());
    // Viewer sent "X-Forwarded-For: 1.2.3.4, 10.0.0.1"; CloudFront appended the real viewer.
    expect(await ipVia(app, `1.2.3.4, 10.0.0.1, 203.0.113.5, ${EDGE}`)).toBe('203.0.113.5');
  });

  test('a spoofer pretending to be CloudFront in the header does not escape: bypassing CloudFront keys on the bypasser', async () => {
    const app = appWith(env());
    // Direct request to nginx: attacker 203.0.113.66 forges "victim, edge"; nginx appends the attacker.
    expect(await ipVia(app, `203.0.113.99, ${EDGE}, 203.0.113.66`)).toBe('203.0.113.66');
  });

  test('requests reaching Node directly (not via a trusted proxy) use the socket address', () => {
    const trust = proxyaddr.compile(buildTrustProxy(env()));
    const req = { connection: { remoteAddress: '203.0.113.66' }, headers: { 'x-forwarded-for': `203.0.113.99, ${EDGE}` } };
    expect(proxyaddr(req, trust)).toBe('203.0.113.66');
  });

  test('IPv6 CloudFront ranges are honoured; non-CloudFront AWS ranges are not trusted', async () => {
    const app = appWith(env());
    expect(await ipVia(app, '203.0.113.5, 2001:db8::7')).toBe('203.0.113.5');
    // 203.0.113.0/24 is listed as EC2 in the file: it must not be trusted.
    expect(await ipVia(app, '203.0.113.5, 203.0.113.200')).toBe('203.0.113.200');
  });

  test('viewers behind the same edge get separate rate-limit buckets; header rotation does not reset a bucket', async () => {
    const app = appWith(env());
    const hit = (xff) => request(app).post('/limited').set('X-Forwarded-For', xff).then((r) => r.status);
    const a = [];
    for (let i = 0; i < 4; i++) a.push(await hit(`9.9.9.${i}, 203.0.113.5, ${EDGE}`)); // spoofed prefix rotates
    expect(a).toEqual([200, 200, 200, 429]);
    expect(await hit(`203.0.113.6, ${EDGE}`)).toBe(200); // different viewer, same edge
  });

  test('without the ranges file, all viewers of an edge share one bucket (documents the old behaviour)', async () => {
    const app = appWith({});
    const hit = (xff) => request(app).post('/limited').set('X-Forwarded-For', xff).then((r) => r.status);
    for (let i = 0; i < 3; i++) expect(await hit(`203.0.113.${10 + i}, ${EDGE}`)).toBe(200);
    expect(await hit(`203.0.113.50, ${EDGE}`)).toBe(429);
  });
});

describe('M4: configuration validation (fail closed)', () => {
  test.each(['true', 'TRUE', '*', '1', '2'])('spoofable TRUST_PROXY=%s is rejected', (v) => {
    expect(() => buildTrustProxy({ TRUST_PROXY: v })).toThrow(/spoofing/);
  });

  test('malformed entries are rejected; keywords/IPs/CIDRs accepted', () => {
    expect(() => buildTrustProxy({ TRUST_PROXY: 'loopback, not-an-ip' })).toThrow(/invalid/);
    expect(() => buildTrustProxy({ TRUST_PROXY: '10.0.0.0/33' })).toThrow(/invalid/);
    expect(buildTrustProxy({ TRUST_PROXY: 'loopback, 10.0.0.1, 192.168.0.0/16, ::1' }))
      .toEqual(['loopback', '10.0.0.1', '192.168.0.0/16', '::1']);
    expect(buildTrustProxy({})).toEqual(['loopback']);
    expect(buildTrustProxy({ TRUST_PROXY: 'false' })).toBe(false);
  });

  test('ranges file: missing, unparsable, unsupported, invalid or empty files are rejected', () => {
    const f = (content) => writeJson(content);
    expect(() => buildTrustProxy({ TRUST_PROXY_CLOUDFRONT_RANGES_FILE: path.join(os.tmpdir(), 'nope-does-not-exist.json') })).toThrow();
    const bad = path.join(os.tmpdir(), `cf-bad-${process.pid}.json`); fs.writeFileSync(bad, '{not json'); tmpFiles.push(bad);
    expect(() => buildTrustProxy({ TRUST_PROXY_CLOUDFRONT_RANGES_FILE: bad })).toThrow(/JSON/);
    expect(() => buildTrustProxy({ TRUST_PROXY_CLOUDFRONT_RANGES_FILE: f({ foo: 1 }) })).toThrow(/unsupported/);
    expect(() => buildTrustProxy({ TRUST_PROXY_CLOUDFRONT_RANGES_FILE: f(['198.51.100.0/24', 'x']) })).toThrow(/invalid/);
    expect(() => buildTrustProxy({ TRUST_PROXY_CLOUDFRONT_RANGES_FILE: f({ prefixes: [{ ip_prefix: '1.0.0.0/8', service: 'EC2' }] }) })).toThrow(/no CloudFront/);
    expect(() => buildTrustProxy({ TRUST_PROXY: 'false', TRUST_PROXY_CLOUDFRONT_RANGES_FILE: f(['198.51.100.0/24']) })).toThrow(/conflicts/);
  });

  test('isValidIpOrCidr', () => {
    ['1.2.3.4', '1.2.3.0/24', '::1', '2001:db8::/32'].forEach((v) => expect(isValidIpOrCidr(v)).toBe(true));
    ['', '1.2.3', '1.2.3.4/x', '1.2.3.4/24/1', '::1/129', 'loopback'].forEach((v) => expect(isValidIpOrCidr(v)).toBe(false));
  });

  test('server refuses to start with a spoofable TRUST_PROXY', () => {
    const backendDir = path.resolve(__dirname, '..', '..');
    const r = spawnSync(process.execPath, ['-e', "require('./server')"], {
      cwd: backendDir,
      env: { ...process.env, NODE_ENV: 'test', TRUST_PROXY: 'true', JWT_SECRET: 'x'.repeat(40), SESSION_SECRET: 'y'.repeat(40), MONGO_URI: 'mongodb://127.0.0.1:1/never' },
      encoding: 'utf8',
      timeout: 30000
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr + r.stdout).toMatch(/TRUST_PROXY/);
  });
});
