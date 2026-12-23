/**
 * H4: MongoDB jti denylist (no Redis), fail-closed revocation checks.
 * Decision 6: administrator-controlled commissioner allow-list.
 */
const h = require('./helpers');
h.setupTestEnv('revoke');
// Synthetic OAuth config so the Google strategy is registered (no real credentials needed).
process.env.GOOGLE_CLIENT_ID = 'phase1-test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'phase1-test-client-secret';
process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/auth/google/callback';

jest.mock('../../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const RevokedToken = require('../../models/RevokedToken');
const ElectionCommissioner = require('../../models/ElectionCommissioner');
const { getRedisClient } = require('../../cache/redisClient');
const { _resetMemoryStore } = require('../../middleware/redisRateLimit');

let app;
let election;
let comm;

beforeAll(async () => {
  app = await h.connectApp();
  comm = await h.makeCommissioner('rev');
  election = await h.makeElection(comm.doc._id);
}, 30000);
afterAll(async () => { await h.teardown(); });
beforeEach(() => { _resetMemoryStore(); jest.restoreAllMocks(); });

const profile = (token) => request(app).get('/api/voter/profile').set('Authorization', `Bearer ${token}`);

describe('H4: token revocation without Redis', () => {
  test('Redis is not in use for these tests', () => {
    expect(getRedisClient()).toBeNull();
  });

  test('logout revokes the token: it is refused afterwards; other sessions keep working', async () => {
    const v = await h.makeVoter(election._id);
    const { generateToken } = require('../../config/jwt');
    const other = generateToken(v.doc._id, 'voter', { electionId: String(election._id), otpVerified: true });
    expect((await profile(v.token)).status).toBe(200);
    const out = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${v.token}`);
    expect(out.status).toBe(200);
    const after = await profile(v.token);
    expect(after.status).toBe(401);
    expect(after.body.tokenRevoked).toBe(true);
    expect((await profile(other)).status).toBe(200);
  });

  test('commissioner logout revokes commissioner tokens too', async () => {
    const c = await h.makeCommissioner('rev2');
    expect((await request(app).get('/api/election/votes').set('Authorization', `Bearer ${c.token}`)).status).toBe(200);
    await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${c.token}`);
    expect((await request(app).get('/api/election/votes').set('Authorization', `Bearer ${c.token}`)).status).toBe(401);
  });

  test('the denylist stores only the jti and an expiry (never the token)', async () => {
    const v = await h.makeVoter(election._id);
    await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${v.token}`);
    const { jti, exp } = jwt.decode(v.token);
    const docs = await mongoose.connection.db.collection('revoked_tokens').find({ jti }).toArray();
    expect(docs).toHaveLength(1);
    expect(JSON.stringify(docs)).not.toContain(v.token);
    expect(JSON.stringify(docs)).not.toContain(v.token.split('.')[2]);
    expect(docs[0].expiresAt.getTime()).toBe(exp * 1000);
    const indexes = await mongoose.connection.db.collection('revoked_tokens').indexes();
    expect(indexes.some((i) => i.key.expiresAt === 1 && i.expireAfterSeconds === 0)).toBe(true);
  });

  test('tokens without a jti, expired tokens, wrong-algorithm and wrong-secret tokens are refused', async () => {
    const v = await h.makeVoter(election._id);
    const base = { userId: String(v.doc._id), role: 'voter', otpVerified: true, electionId: String(election._id) };
    const noJti = jwt.sign(base, process.env.JWT_SECRET, { expiresIn: '1h' });
    const expired = jwt.sign(base, process.env.JWT_SECRET, { expiresIn: -10, jwtid: 'x' });
    const hs512 = jwt.sign(base, process.env.JWT_SECRET, { expiresIn: '1h', algorithm: 'HS512', jwtid: 'y' });
    const otherSecret = jwt.sign(base, 'some-other-secret-value-0000000000000', { expiresIn: '1h', jwtid: 'z' });
    for (const t of [noJti, expired, hs512, otherSecret]) {
      expect((await profile(t)).status).toBe(401);
    }
  });

  test('if the revocation check cannot be performed, requests FAIL CLOSED (503)', async () => {
    const v = await h.makeVoter(election._id);
    jest.spyOn(RevokedToken, 'exists').mockRejectedValue(new Error('db down'));
    const res = await profile(v.token);
    expect(res.status).toBe(503);
  });

  test('passport session cookies are no longer accepted as authentication', async () => {
    const res = await request(app).get('/api/election/votes').set('Cookie', 'connect.sid=s%3Afake.signature');
    expect(res.status).toBe(401);
  });
});

describe('Commissioner allow-list (Google OAuth)', () => {
  const passport = require('../../config/passport');
  const strategy = () => passport._strategy('google');
  const verifyCb = (profileObj) => new Promise((resolve, reject) => {
    strategy()._verify('at', 'rt', profileObj, (err, user, info) => (err ? reject(err) : resolve({ user, info })));
  });
  const googleProfile = (email, verified = true) => ({
    displayName: 'Test', emails: [{ value: email, verified }], _json: { email_verified: verified }
  });

  const run = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_CALLBACK_URL
    ? test : test.skip;

  test('allow-list helper: listed addresses only, case-insensitive; empty list allows nobody', () => {
    expect(passport.isAllowedCommissionerEmail('ALLOWED-commissioner@example.test')).toBe(true);
    expect(passport.isAllowedCommissionerEmail('random@gmail.com')).toBe(false);
    const saved = process.env.COMMISSIONER_EMAIL_ALLOWLIST;
    process.env.COMMISSIONER_EMAIL_ALLOWLIST = '';
    expect(passport.isAllowedCommissionerEmail('allowed-commissioner@example.test')).toBe(false);
    process.env.COMMISSIONER_EMAIL_ALLOWLIST = saved;
  });

  run('an arbitrary Google account does NOT become a commissioner', async () => {
    const { user } = await verifyCb(googleProfile('stranger@gmail.com'));
    expect(user).toBe(false);
    expect(await ElectionCommissioner.countDocuments({ email: 'stranger@gmail.com' })).toBe(0);
  });

  run('an existing commissioner removed from the allow-list can no longer sign in', async () => {
    await ElectionCommissioner.create({ name: 'Old', email: 'old-commissioner@example.test', authMethod: 'google' });
    const { user } = await verifyCb(googleProfile('old-commissioner@example.test'));
    expect(user).toBe(false);
  });

  run('an allow-listed but unverified Google e-mail is refused', async () => {
    const { user } = await verifyCb(googleProfile('allowed-commissioner@example.test', false));
    expect(user).toBe(false);
  });

  run('an allow-listed, verified e-mail signs in', async () => {
    const { user } = await verifyCb(googleProfile('Allowed-Commissioner@example.test'));
    expect(user).toBeTruthy();
    expect(user.email).toBe('allowed-commissioner@example.test');
  });
});
