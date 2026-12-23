/**
 * Security Hardening Tests (repaired in Phase 1 closure, finding M3).
 *
 * Previous version: broken Election fixture (non-existent startDate/endDate,
 * missing required fields), non-existent routes (/api/elections/vote,
 * /api/commissioner/elections) that "passed" on 404, two tests without any
 * assertion, Redis-only revocation, and a shared database wiped with
 * deleteMany({}). This version uses real fixtures and routes, exact status
 * expectations, and an isolated, disposable database (see test/phase1/helpers.js).
 */
const h = require('./phase1/helpers');
h.setupTestEnv('hardening');

jest.mock('../utils/emailService', () => ({
  sendOTPEmail: jest.fn().mockResolvedValue(true),
  sendRegistrationEmail: jest.fn().mockResolvedValue(true),
  sendFaceRegistrationEmail: jest.fn().mockResolvedValue(true)
}));

const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const Voter = require('../models/Voter');
const VoterParticipation = require('../models/VoterParticipation');
const { revokeToken, isTokenRevoked } = require('../services/tokenRevocation');
const { encryptFaceEncoding, decryptFaceEncoding, isEncrypted, processFaceEncoding } = require('../services/encryptionService');
const { _resetMemoryStore } = require('../middleware/redisRateLimit');

describe('Security Hardening Tests', () => {
  let app;
  let commissioner;
  let testElection;

  beforeAll(async () => {
    app = await h.connectApp();
    commissioner = await h.makeCommissioner('hard');
    testElection = await h.makeElection(commissioner.doc._id);
  }, 30000);

  afterAll(async () => {
    await h.teardown();
  });

  beforeEach(() => _resetMemoryStore());

  describe('Account Lockout Tests', () => {
    let lockoutVoter;

    beforeEach(async () => {
      lockoutVoter = (await h.makeVoter(testElection._id, { failedLoginAttempts: 0, accountLocked: false })).doc;
      lockoutVoter = await Voter.findById(lockoutVoter._id).select('+failedLoginAttempts +accountLocked +accountLockedUntil');
    });

    it('should lock account after 5 failed attempts', async () => {
      const { recordFailedAttempt, isAccountLocked } = require('../middleware/accountLockout');
      for (let i = 0; i < 5; i++) {
        await recordFailedAttempt(lockoutVoter);
      }
      expect(isAccountLocked(lockoutVoter)).toBe(true);
      expect(lockoutVoter.accountLocked).toBe(true);
      expect(lockoutVoter.failedLoginAttempts).toBe(5);
    });

    it('should not lock account before 5 attempts', async () => {
      const { recordFailedAttempt, isAccountLocked } = require('../middleware/accountLockout');
      for (let i = 0; i < 4; i++) {
        await recordFailedAttempt(lockoutVoter);
      }
      expect(isAccountLocked(lockoutVoter)).toBe(false);
      expect(lockoutVoter.accountLocked).toBe(false);
    });

    it('should unlock account after lockout period', async () => {
      const { recordFailedAttempt, isAccountLocked, LOCKOUT_DURATION_MINUTES } = require('../middleware/accountLockout');
      for (let i = 0; i < 5; i++) {
        await recordFailedAttempt(lockoutVoter);
      }
      expect(isAccountLocked(lockoutVoter)).toBe(true);
      lockoutVoter.accountLockedUntil = new Date(Date.now() - (LOCKOUT_DURATION_MINUTES * 60 * 1000) - 1000);
      await lockoutVoter.save();
      expect(isAccountLocked(lockoutVoter)).toBe(false);
    });
  });

  describe('Token Revocation Tests (MongoDB denylist, no Redis)', () => {
    it('should revoke a token by its jti', async () => {
      const v = await h.makeVoter(testElection._id);
      const payload = jwt.decode(v.token);
      expect(await isTokenRevoked(payload.jti)).toBe(false);
      expect(await revokeToken(payload, 'test')).toBe(true);
      expect(await isTokenRevoked(payload.jti)).toBe(true);
    });

    it('should treat tokens without an identifier as revoked', async () => {
      expect(await isTokenRevoked(undefined)).toBe(true);
      expect(await revokeToken({ userId: 'x' }, 'test')).toBe(false);
    });

    it('should store only the identifier, never the token', async () => {
      const v = await h.makeVoter(testElection._id);
      await revokeToken(jwt.decode(v.token), 'test');
      const docs = await mongoose.connection.db.collection('revoked_tokens').find({}).toArray();
      expect(JSON.stringify(docs)).not.toContain(v.token);
    });
  });

  describe('Face Encoding Encryption Tests', () => {
    it('should encrypt face encoding', () => {
      const encoding = Array(128).fill(0.1);
      const encrypted = encryptFaceEncoding(encoding);
      expect(encrypted).toBeTruthy();
      expect(typeof encrypted).toBe('string');
      expect(isEncrypted(encrypted)).toBe(true);
    });

    it('should decrypt face encoding', () => {
      const encoding = Array(128).fill(0.1);
      const decrypted = decryptFaceEncoding(encryptFaceEncoding(encoding));
      expect(Array.isArray(decrypted)).toBe(true);
      expect(decrypted.length).toBe(128);
      expect(decrypted).toEqual(encoding);
    });

    it('should detect encrypted encodings', () => {
      const encoding = Array(128).fill(0.1);
      expect(isEncrypted(encryptFaceEncoding(encoding))).toBe(true);
      expect(isEncrypted(encoding)).toBe(false);
    });

    it('should handle encryption/decryption process automatically', () => {
      const encoding = Array(128).fill(0.1);
      const encrypted = processFaceEncoding(encoding, true);
      expect(isEncrypted(encrypted)).toBe(true);
      const decrypted = processFaceEncoding(encrypted, false);
      expect(decrypted).toEqual(encoding);
    });

    it('should throw error for invalid encoding format', () => {
      expect(() => encryptFaceEncoding([1, 2, 3])).toThrow();
    });

    it('should refuse to encrypt with a weak key', () => {
      const saved = process.env.FACE_ENCODING_ENCRYPTION_KEY;
      process.env.FACE_ENCODING_ENCRYPTION_KEY = 'weak';
      expect(() => encryptFaceEncoding(Array(128).fill(0.1))).toThrow();
      process.env.FACE_ENCODING_ENCRYPTION_KEY = saved;
    });
  });

  describe('Security Middleware Integration Tests', () => {
    let voterToken;

    beforeEach(async () => {
      const v = await h.makeVoter(testElection._id, { faceEncoding: Array(128).fill(0.1), faceRegistered: true });
      voterToken = v.token;
    });

    it('should block requests with revoked tokens', async () => {
      await revokeToken(jwt.decode(voterToken), 'test');
      const response = await request(app).get('/api/face/status').set('Authorization', `Bearer ${voterToken}`);
      expect(response.status).toBe(401);
      expect(response.body.tokenRevoked).toBe(true);
    });

    it('should allow requests with valid tokens', async () => {
      const response = await request(app).get('/api/face/status').set('Authorization', `Bearer ${voterToken}`);
      expect(response.status).toBe(200);
    });

    it('should enforce HTTPS in production', () => {
      const originalEnv = process.env.NODE_ENV;
      const originalEnforce = process.env.ENFORCE_HTTPS;
      process.env.NODE_ENV = 'production';
      process.env.ENFORCE_HTTPS = 'true';
      const { httpsEnforcement } = require('../middleware/httpsEnforcement');
      const req = { secure: false, protocol: 'http', hostname: 'vote.example.test', originalUrl: '/api/health', get: () => null };
      const res = { redirect: jest.fn() };
      const next = jest.fn();
      try {
        httpsEnforcement(req, res, next);
        expect(res.redirect).toHaveBeenCalledWith(301, 'https://vote.example.test/api/health');
        expect(next).not.toHaveBeenCalled();
      } finally {
        process.env.NODE_ENV = originalEnv;
        process.env.ENFORCE_HTTPS = originalEnforce;
      }
    });
  });

  describe('Rate Limiting Tests', () => {
    it('should respect rate limits for login endpoint', async () => {
      const { checkRateLimit, RATE_LIMITS } = require('../middleware/redisRateLimit');
      const config = RATE_LIMITS.login;
      for (let i = 0; i < config.maxRequests; i++) {
        expect((await checkRateLimit('test-ip', 'login', config)).allowed).toBe(true);
      }
      expect((await checkRateLimit('test-ip', 'login', config)).allowed).toBe(false);
    });

    it('should respect rate limits for OTP endpoint', async () => {
      const { checkRateLimit, RATE_LIMITS } = require('../middleware/redisRateLimit');
      const config = RATE_LIMITS.otp;
      for (let i = 0; i < config.maxRequests; i++) {
        expect((await checkRateLimit('test-ip-otp', 'otp', config)).allowed).toBe(true);
      }
      expect((await checkRateLimit('test-ip-otp', 'otp', config)).allowed).toBe(false);
    });
  });

  describe('Security Headers Tests', () => {
    it('should include security headers on API responses', async () => {
      const res = await request(app).get('/api/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBeDefined();
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('should include HSTS header in production', () => {
      const { hstsMiddleware } = require('../middleware/httpsEnforcement');
      const res = { setHeader: (name, value) => { res[name] = value; } };
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        hstsMiddleware({}, res, () => {});
        expect(res['Strict-Transport-Security']).toMatch(/max-age=\d+/);
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });
  });

  describe('Authentication Bypass Prevention Tests', () => {
    const vote = (token) => request(app)
      .post('/api/election/vote')
      .set('Authorization', `Bearer ${token}`)
      .send({ electionId: String(testElection._id), post: 'President', candidate: 'Alice' });

    it('should not allow voting without face verification when required (no encoding)', async () => {
      const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
      process.env.FACE_VERIFICATION_REQUIRED = 'true';
      try {
        const v = await h.makeVoter(testElection._id, { faceVerified: false });
        const response = await vote(v.token);
        expect(response.status).toBe(403);
        expect(response.body.requiresFaceEncoding).toBe(true);
        expect(await VoterParticipation.countDocuments({ voterId: v.doc._id })).toBe(0);
      } finally {
        process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
      }
    });

    it('should not allow voting without face verification even with encoding', async () => {
      const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
      process.env.FACE_VERIFICATION_REQUIRED = 'true';
      try {
        const v = await h.makeVoter(testElection._id, { faceEncoding: Array(128).fill(0.1), faceRegistered: true, faceVerified: false });
        const response = await vote(v.token);
        expect(response.status).toBe(403);
        expect(response.body.requiresFaceVerification).toBe(true);
        expect(await VoterParticipation.countDocuments({ voterId: v.doc._id })).toBe(0);
      } finally {
        process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
      }
    });

    it('should not accept a voter token that was not issued after OTP verification', async () => {
      const { generateToken } = require('../config/jwt');
      const v = await h.makeVoter(testElection._id);
      const preOtp = generateToken(v.doc._id, 'voter');
      expect((await vote(preOtp)).status).toBe(401);
    });
  });

  describe('Privilege Escalation Prevention Tests', () => {
    it('should prevent voters from accessing commissioner endpoints', async () => {
      const v = await h.makeVoter(testElection._id, { faceEncoding: Array(128).fill(0.1), faceRegistered: true, faceVerified: true });
      const auth = { Authorization: `Bearer ${v.token}` };
      expect((await request(app).get('/api/election/votes').set(auth)).status).toBe(403);
      expect((await request(app).get(`/api/voters/${testElection._id}`).set(auth)).status).toBe(403);
      expect((await request(app).get(`/api/election/${testElection._id}/detailed-analytics`).set(auth)).status).toBe(403);
      expect((await request(app).post('/api/election/create').set(auth).send({})).status).toBe(403);
      expect((await request(app).post('/api/face/upload').set(auth).send({})).status).toBe(403);
    });

    it('should prevent commissioner from voting', async () => {
      const response = await request(app)
        .post('/api/election/vote')
        .set('Authorization', `Bearer ${commissioner.token}`)
        .send({ electionId: String(testElection._id), post: 'President', candidate: 'Alice' });
      expect(response.status).toBe(403);
      expect(await VoterParticipation.countDocuments({ electionId: testElection._id })).toBe(0);
    });
  });
});
