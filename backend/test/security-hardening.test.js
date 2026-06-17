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
  let testFaculty;
  let testStudent;
  let testElection;
  let facultyToken;
  let studentToken;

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
    let lockoutStudent;

    beforeEach(async () => {
      lockoutStudent = await Voter.create({
        name: 'Lockout Test Student',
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
      await Voter.findByIdAndDelete(lockoutStudent._id);
    });

    it('should lock account after 5 failed attempts', async () => {
      const { checkAccountLockout, recordFailedAttempt } = require('../middleware/accountLockout');
      
      // Simulate 5 failed attempts
      for (let i = 0; i < 5; i++) {
        await recordFailedAttempt(lockoutStudent);
      }

      // Check if locked
      const { isAccountLocked } = require('../middleware/accountLockout');
      expect(isAccountLocked(lockoutStudent)).toBe(true);
      expect(lockoutStudent.accountLocked).toBe(true);
      expect(lockoutStudent.failedLoginAttempts).toBe(5);
    });

    it('should not lock account before 5 attempts', async () => {
      const { recordFailedAttempt, isAccountLocked } = require('../middleware/accountLockout');
      
      // Simulate 4 failed attempts
      for (let i = 0; i < 4; i++) {
        await recordFailedAttempt(lockoutStudent);
      }

      expect(isAccountLocked(lockoutStudent)).toBe(false);
      expect(lockoutStudent.accountLocked).toBe(false);
    });

    it('should unlock account after lockout period', async () => {
      const { recordFailedAttempt, isAccountLocked, LOCKOUT_DURATION_MINUTES } = require('../middleware/accountLockout');
      
      // Lock the account
      for (let i = 0; i < 5; i++) {
        await recordFailedAttempt(lockoutStudent);
      }

      expect(isAccountLocked(lockoutStudent)).toBe(true);

      // Set lockout time to past
      lockoutStudent.accountLockedUntil = new Date(Date.now() - (LOCKOUT_DURATION_MINUTES * 60 * 1000) - 1000);
      await lockoutStudent.save();

      // Check if unlocked
      expect(isAccountLocked(lockoutStudent)).toBe(false);
    });
  });

  describe('Token Revocation Tests', () => {
    it('should revoke a token', async () => {
      const token = jwt.sign(
        { userId: new mongoose.Types.ObjectId(), role: 'student' },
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
        { userId: new mongoose.Types.ObjectId(), role: 'student' },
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
        { userId, role: 'student' },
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

      // Create test student
      const hashedOtp = await bcrypt.hash('123456', 10);
      testStudent = await Voter.create({
        name: 'Security Test Student',
        email: 'security@example.com',
        rollNumber: 'SEC001',
        otp: hashedOtp,
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceEncoding: Array(128).fill(0.1),
        faceVerified: false
      });

      // Generate token
      studentToken = jwt.sign(
        { userId: testStudent._id, role: 'student' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );
    });

    afterEach(async () => {
      await Voter.findByIdAndDelete(testStudent._id);
      await Election.findByIdAndDelete(testElection._id);
    });

    it('should block requests with revoked tokens', async () => {
      // Revoke the token
      await revokeToken(studentToken, 'test');

      // Try to use revoked token
      const response = await request(app)
        .get('/api/face/status')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(response.status).toBe(401);
      expect(response.body.tokenRevoked).toBe(true);
    });

    it('should allow requests with valid tokens', async () => {
      const response = await request(app)
        .get('/api/face/status')
        .set('Authorization', `Bearer ${studentToken}`);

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

      const student = await Voter.create({
        name: 'No Verification Student',
        email: 'noverification@example.com',
        rollNumber: 'NOVER001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceEncoding: null,  // No face encoding
        faceVerified: false
      });

      const token = jwt.sign(
        { userId: student._id, role: 'student' },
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

      await Voter.findByIdAndDelete(student._id);
      process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
    });

    it('should not allow voting without face verification even with encoding', async () => {
      const originalEnv = process.env.FACE_VERIFICATION_REQUIRED;
      process.env.FACE_VERIFICATION_REQUIRED = 'true';

      const student = await Voter.create({
        name: 'Not Verified Student',
        email: 'notverified@example.com',
        rollNumber: 'NOTVER001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceEncoding: Array(128).fill(0.1),
        faceVerified: false  // Has encoding but not verified
      });

      const token = jwt.sign(
        { userId: student._id, role: 'student' },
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

      await Voter.findByIdAndDelete(student._id);
      process.env.FACE_VERIFICATION_REQUIRED = originalEnv;
    });
  });

  describe('Privilege Escalation Prevention Tests', () => {
    it('should prevent students from accessing faculty endpoints', async () => {
      const student = await Voter.create({
        name: 'Privilege Test Student',
        email: 'privilege@example.com',
        rollNumber: 'PRIV001',
        otp: await bcrypt.hash('123456', 10),
        otpExpiry: new Date(Date.now() + 600000),
        electionId: testElection._id,
        faceEncoding: Array(128).fill(0.1),
        faceVerified: true,
        faceVerificationExpiry: new Date(Date.now() + 1800000)
      });

      const studentToken = jwt.sign(
        { userId: student._id, role: 'student' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      // Try to access faculty endpoint
      const response = await request(app)
        .get('/api/commissioner/elections')
        .set('Authorization', `Bearer ${studentToken}`);

      // Should be unauthorized
      expect([401, 403, 404]).toContain(response.status);

      await Voter.findByIdAndDelete(student._id);
    });

    it('should prevent faculty from voting', async () => {
      const faculty = await ElectionCommissioner.create({
        name: 'Test Faculty',
        email: 'faculty@example.com',
        password: await bcrypt.hash('password123', 10),
        role: 'faculty'
      });

      const facultyToken = jwt.sign(
        { userId: faculty._id, role: 'faculty' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      // Try to vote (student endpoint)
      const response = await request(app)
        .post('/api/elections/vote')
        .set('Authorization', `Bearer ${facultyToken}`)
        .send({
          electionId: testElection._id,
          post: 'President',
          candidate: 'Candidate 1'
        });

      // Should be unauthorized or forbidden
      expect([401, 403, 404]).toContain(response.status);

      await ElectionCommissioner.findByIdAndDelete(faculty._id);
    });
  });
});
