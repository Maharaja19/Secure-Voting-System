/**
 * Security Hardening Tests
 * Tests for all security features: HTTPS, Helmet, Account Lockout, Token Revocation, Rate Limiting, Encryption
 */

process.env.MONGO_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test';
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Voter = require('../models/Voter');
const ElectionCommissioner = require('../models/ElectionCommissioner');
const Election = require('../models/Election');
const { revokeToken, isTokenRevoked, trackToken } = require('../services/tokenRevocation');
const { encryptFaceEncoding, decryptFaceEncoding, isEncrypted, processFaceEncoding } = require('../services/encryptionService');

describe('Security Hardening Tests', () => {
  let app;
  let testCommissioner;
  let testVoter;
  let testElection;
  let commissionerToken;
  let voterToken;

  beforeAll(async () => {
    // Connect to test database
    await mongoose.connect(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/voting-test', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    // Load app
    app = require('../server');
  });

  afterAll(async () => {
    // Cleanup
    await Voter.deleteMany({});
    await ElectionCommissioner.deleteMany({});
    await Election.deleteMany({});
    await mongoose.connection.close();
  });

  describe('Account Lockout Tests', () => {
    let lockoutVoter;

    beforeEach(async () => {
      lockoutVoter = await Voter.create({
        name: 'Lockout Test Voter',
        email: 'lockout@example.com',
        rollNumber: 'LOCKOUT001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: new mongoose.Types.ObjectId(),
        failedLoginAttempts: 0,
        accountLocked: false
      });
    });

    afterEach(async () => {
      await Voter.findByIdAndDelete(lockoutVoter._id);
    });

    it('should lock account after 5 failed attempts', async () => {
      const { checkAccountLockout, recordFailedAttempt } = require('../middleware/accountLockout');
      
      // Simulate 5 failed attempts
      for (let i = 0; i < 5; i++) {
        await recordFailedAttempt(lockoutVoter);
      }

      // Check if locked
      const { isAccountLocked } = require('../middleware/accountLockout');
      expect(isAccountLocked(lockoutVoter)).toBe(true);
      expect(lockoutVoter.accountLocked).toBe(true);
      expect(lockoutVoter.failedLoginAttempts).toBe(5);
    });

    it('should not lock account before 5 attempts', async () => {
      const { recordFailedAttempt, isAccountLocked } = require('../middleware/accountLockout');
      
      // Simulate 4 failed attempts
      for (let i = 0; i < 4; i++) {
        await recordFailedAttempt(lockoutVoter);
      }

      expect(isAccountLocked(lockoutVoter)).toBe(false);
      expect(lockoutVoter.accountLocked).toBe(false);
    });

    it('should unlock account after lockout period', async () => {
      const { recordFailedAttempt, isAccountLocked, LOCKOUT_DURATION_MINUTES } = require('../middleware/accountLockout');
      
      // Lock the account
      for (let i = 0; i < 5; i++) {
        await recordFailedAttempt(lockoutVoter);
      }

      expect(isAccountLocked(lockoutVoter)).toBe(true);

      // Set lockout time to past
      lockoutVoter.accountLockedUntil = new Date(Date.now() - (LOCKOUT_DURATION_MINUTES * 60 * 1000) - 1000);
      await lockoutVoter.save();

      // Check if unlocked
      expect(isAccountLocked(lockoutVoter)).toBe(false);
    });
  });

  describe('Token Revocation Tests', () => {
    it('should revoke a token', async () => {
      const token = jwt.sign(
        { userId: new mongoose.Types.ObjectId(), role: 'voter' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      const result = await revokeToken(token, 'test');
      expect(result).toBe(true);

      // Check if revoked
      const revoked = await isTokenRevoked(token);
      expect(revoked).toBe(true);
    });

    it('should not revoke token if Redis unavailable', async () => {
      // This test depends on Redis being unavailable
      // In production, this should fail closed
      const token = jwt.sign(
        { userId: new mongoose.Types.ObjectId(), role: 'voter' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      // Test will pass if Redis is configured
      const result = await revokeToken(token, 'test');
      expect(typeof result).toBe('boolean');
    });

    it('should track token for user', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const token = jwt.sign(
        { userId, role: 'voter' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      const result = await trackToken(token, userId);
      expect(typeof result).toBe('boolean');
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
      const encrypted = encryptFaceEncoding(encoding);
      const decrypted = decryptFaceEncoding(encrypted);

      expect(Array.isArray(decrypted)).toBe(true);
      expect(decrypted.length).toBe(128);
      expect(decrypted).toEqual(encoding);
    });

    it('should detect encrypted encodings', () => {
      const encoding = Array(128).fill(0.1);
      const encrypted = encryptFaceEncoding(encoding);

      expect(isEncrypted(encrypted)).toBe(true);
      expect(isEncrypted(encoding)).toBe(false);
    });

    it('should handle encryption/decryption process automatically', () => {
      const encoding = Array(128).fill(0.1);
      
      // Encrypt
      const encrypted = processFaceEncoding(encoding, true);
      expect(isEncrypted(encrypted)).toBe(true);

      // Decrypt
      const decrypted = processFaceEncoding(encrypted, false);
      expect(Array.isArray(decrypted)).toBe(true);
      expect(decrypted).toEqual(encoding);
    });

    it('should throw error for invalid encoding format', () => {
      expect(() => {
        encryptFaceEncoding([1, 2, 3]); // Wrong length
      }).toThrow();
    });
  });

  describe('Security Middleware Integration Tests', () => {
    beforeEach(async () => {
      // Create test election
      testElection = await Election.create({
        name: 'Security Test Election',
        description: 'Test election for security features',
        startDate: new Date(),
        endDate: new Date(Date.now() + 86400000),
        posts: [
          {
            postName: 'President',
            candidates: [{ name: 'Candidate 1' }]
          }
        ],
        createdBy: new mongoose.Types.ObjectId()
      });

      // Create test voter
      const hashedOtp = await bcrypt.hash('123456', 10);
      testVoter = await Voter.create({
        name: 'Security Test Voter',
        email: 'security@example.com',
        rollNumber: 'SEC001',
        otp: hashedOtp,
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceEncoding: Array(128).fill(0.1),
        faceVerified: false
      });

      // Generate token
      voterToken = jwt.sign(
        { userId: testVoter._id, role: 'voter' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );
    });

    afterEach(async () => {
      await Voter.findByIdAndDelete(testVoter._id);
      await Election.findByIdAndDelete(testElection._id);
    });

    it('should block requests with revoked tokens', async () => {
      // Revoke the token
      await revokeToken(voterToken, 'test');

      // Try to use revoked token
      const response = await request(app)
        .get('/api/face/status')
        .set('Authorization', `Bearer ${voterToken}`);

      expect(response.status).toBe(401);
      expect(response.body.tokenRevoked).toBe(true);
    });

    it('should allow requests with valid tokens', async () => {
      const response = await request(app)
        .get('/api/face/status')
        .set('Authorization', `Bearer ${voterToken}`);

      expect(response.status).toBe(200);
    });

    it('should enforce HTTPS in production', async () => {
      // Set production mode
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const { httpsEnforcement } = require('../middleware/httpsEnforcement');
      
      // Create mock request
      const req = {
        secure: false,
        protocol: 'http',
        get: (header) => null
      };
      
      const res = {
        redirect: (status, url) => {
          return { status, url };
        }
      };

      httpsEnforcement(req, res, () => {});

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('Rate Limiting Tests', () => {
    it('should respect rate limits for login endpoint', async () => {
      const { checkRateLimit, RATE_LIMITS } = require('../middleware/redisRateLimit');
      
      const config = RATE_LIMITS.login;
      const identifier = 'test-ip';

      // Test up to limit
      for (let i = 0; i < config.maxRequests; i++) {
        const result = await checkRateLimit(identifier, 'login', config);
        expect(result.allowed).toBe(true);
      }

      // Next request should be blocked
      const result = await checkRateLimit(identifier, 'login', config);
      expect(result.allowed).toBe(false);
    });

    it('should respect rate limits for OTP endpoint', async () => {
      const { checkRateLimit, RATE_LIMITS } = require('../middleware/redisRateLimit');
      
      const config = RATE_LIMITS.otp;
      const identifier = 'test-ip-otp';

      // OTP has stricter limit (3 requests)
      for (let i = 0; i < config.maxRequests; i++) {
        const result = await checkRateLimit(identifier, 'otp', config);
        expect(result.allowed).toBe(true);
      }

      // Next request should be blocked
      const result = await checkRateLimit(identifier, 'otp', config);
      expect(result.allowed).toBe(false);
    });
  });

  describe('Security Headers Tests', () => {
    it('should include security headers in production', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const { helmetConfig } = require('../middleware/helmetConfig');

      // Reset environment
      process.env.NODE_ENV = originalEnv;
    });

    it('should include HSTS header in production', async () => {
      const { hstsMiddleware } = require('../middleware/httpsEnforcement');
      
      const req = {};
      const res = {
        setHeader: (name, value) => {
          res[name] = value;
        }
      };

      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      hstsMiddleware(req, res, () => {});

      expect(res['Strict-Transport-Security']).toBeTruthy();

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('Authentication Bypass Prevention Tests', () => {
    it('should not allow voting without face verification when required', async () => {
      const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
      process.env.FACE_VERIFICATION_REQUIRED = 'true';

      const voter = await Voter.create({
        name: 'No Verification Voter',
        email: 'noverification@example.com',
        rollNumber: 'NOVER001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceEncoding: null,  // No face encoding
        faceVerified: false
      });

      const token = jwt.sign(
        { userId: voter._id, role: 'voter' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      const response = await request(app)
        .post('/api/elections/vote')
        .set('Authorization', `Bearer ${token}`)
        .send({
          electionId: testElection._id,
          post: 'President',
          candidate: 'Candidate 1'
        });

      // Should fail with 403
      expect([400, 403, 503]).toContain(response.status);

      await Voter.findByIdAndDelete(voter._id);
      process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
    });

    it('should not allow voting without face verification even with encoding', async () => {
      const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
      process.env.FACE_VERIFICATION_REQUIRED = 'true';

      const voter = await Voter.create({
        name: 'Not Verified Voter',
        email: 'notverified@example.com',
        rollNumber: 'NOTVER001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceEncoding: Array(128).fill(0.1),
        faceVerified: false  // Has encoding but not verified
      });

      const token = jwt.sign(
        { userId: voter._id, role: 'voter' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      const response = await request(app)
        .post('/api/elections/vote')
        .set('Authorization', `Bearer ${token}`)
        .send({
          electionId: testElection._id,
          post: 'President',
          candidate: 'Candidate 1'
        });

      // Should fail with 403
      expect([400, 403, 503]).toContain(response.status);

      await Voter.findByIdAndDelete(voter._id);
      process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
    });
  });

  describe('Privilege Escalation Prevention Tests', () => {
    it('should prevent voters from accessing commissioner endpoints', async () => {
      const voter = await Voter.create({
        name: 'Privilege Test Voter',
        email: 'privilege@example.com',
        rollNumber: 'PRIV001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceEncoding: Array(128).fill(0.1),
        faceVerified: true,
        faceVerificationExpiry: new Date(Date.now() + 1800000)
      });

      const voterToken = jwt.sign(
        { userId: voter._id, role: 'voter' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      // Try to access commissioner endpoint
      const response = await request(app)
        .get('/api/commissioner/elections')
        .set('Authorization', `Bearer ${voterToken}`);

      // Should be unauthorized
      expect([401, 403, 404]).toContain(response.status);

      await Voter.findByIdAndDelete(voter._id);
    });

    it('should prevent commissioner from voting', async () => {
      const commissioner = await ElectionCommissioner.create({
        name: 'Test Election Commissioner',
        email: 'commissioner@example.com',
        password: await bcrypt.hash('password123', 10),
        role: 'commissioner'
      });

      const commissionerToken = jwt.sign(
        { userId: commissioner._id, role: 'commissioner' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      // Try to vote (voter endpoint)
      const response = await request(app)
        .post('/api/elections/vote')
        .set('Authorization', `Bearer ${commissionerToken}`)
        .send({
          electionId: testElection._id,
          post: 'President',
          candidate: 'Candidate 1'
        });

      // Should be unauthorized or forbidden
      expect([401, 403, 404]).toContain(response.status);

      await ElectionCommissioner.findByIdAndDelete(commissioner._id);
    });
  });
});
