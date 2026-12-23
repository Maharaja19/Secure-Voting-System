const mongoose = require('mongoose');
const authMiddleware = require('../../middleware/authMiddleware');
const roleMiddleware = require('../../middleware/roleMiddleware');
const timeMiddleware = require('../../middleware/timeMiddleware');
const otpMiddleware = require('../../middleware/otpMiddleware');
const { httpsEnforcement, hstsMiddleware, getSecureCookieOptions } = require('../../middleware/httpsEnforcement');
const { getHelmetMiddleware, getContentSecurityPolicy } = require('../../middleware/helmetConfig');
const { checkRateLimit, RATE_LIMITS } = require('../../middleware/redisRateLimit');
const { isAccountLocked, recordFailedAttempt, resetFailedAttempts } = require('../../middleware/accountLockout');

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const Voter = require('../../models/Voter');
const Election = require('../../models/Election');

jest.mock('../../models/Voter');
jest.mock('../../models/Election');
jest.mock('../../config/jwt', () => ({
  verifyToken: jest.fn().mockImplementation((token) => {
    if (token === 'valid-token') return { userId: 'voter-id-123', role: 'voter', jti: 'jti-valid', otpVerified: true };
    if (token === 'revoked-token') return { userId: 'voter-id-123', role: 'voter', jti: 'jti-revoked', otpVerified: true };
    if (token === 'pre-otp-token') return { userId: 'voter-id-123', role: 'voter', jti: 'jti-preotp' };
    if (token === 'no-jti-token') return { userId: 'voter-id-123', role: 'voter', otpVerified: true };
    if (token === 'db-down-token') return { userId: 'voter-id-123', role: 'voter', jti: 'jti-dbdown', otpVerified: true };
    return null;
  })
}));
jest.mock('../../services/tokenRevocation', () => ({
  isTokenRevoked: jest.fn().mockImplementation(async (jti) => {
    if (jti === 'jti-dbdown') throw new Error('db down');
    return jti === 'jti-revoked';
  })
}));
jest.mock('../../cache/redisClient', () => {
  const mockRedis = {
    get: jest.fn().mockResolvedValue('2'),
    incr: jest.fn().mockResolvedValue(3),
    expire: jest.fn().mockResolvedValue(true),
    ttl: jest.fn().mockResolvedValue(60)
  };
  return {
    getRedisClient: jest.fn().mockReturnValue(mockRedis)
  };
});

describe('Middleware Unit Tests', () => {
  let req, res, next;

  beforeEach(() => {
    req = {
      headers: {},
      body: {},
      query: {},
      params: {},
      path: '',
      ip: '127.0.0.1',
      connection: { remoteAddress: '127.0.0.1' }
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      redirect: jest.fn()
    };
    next = jest.fn();
    jest.clearAllMocks();
  });

  describe('authMiddleware', () => {
    test('should pass valid token', async () => {
      req.headers.authorization = 'Bearer valid-token';
      await authMiddleware(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(req.user.userId).toBe('voter-id-123');
    });

    test('should reject invalid token', async () => {
      req.headers.authorization = 'Bearer invalid-token';
      await authMiddleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ message: 'Invalid token' });
    });

    test('should reject revoked token', async () => {
      req.headers.authorization = 'Bearer revoked-token';
      await authMiddleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ tokenRevoked: true }));
      expect(next).not.toHaveBeenCalled();
    });

    test('should reject tokens without a jti and voter tokens not issued after OTP', async () => {
      for (const t of ['no-jti-token', 'pre-otp-token']) {
        res.status.mockClear(); next.mockClear();
        req.headers.authorization = `Bearer ${t}`;
        await authMiddleware(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
      }
    });

    test('should fail closed (503) when the revocation check is unavailable', async () => {
      req.headers.authorization = 'Bearer db-down-token';
      await authMiddleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(503);
      expect(next).not.toHaveBeenCalled();
    });

    test('should not accept a session user without a bearer token', async () => {
      req.user = { _id: 'session-user' };
      await authMiddleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('roleMiddleware', () => {
    test('should allow user with allowed role', () => {
      req.user = { role: 'commissioner' };
      const middleware = roleMiddleware(['commissioner', 'admin']);
      middleware(req, res, next);
      expect(next).toHaveBeenCalled();
    });

    test('should block user with disallowed role', () => {
      req.user = { role: 'voter' };
      const middleware = roleMiddleware(['commissioner']);
      middleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });
  });

  describe('timeMiddleware', () => {
    test('should fail if electionId is missing', async () => {
      await timeMiddleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    test('should pass if election is active', async () => {
      req.body.electionId = new mongoose.Types.ObjectId().toString();
      const mockElection = {
        status: 'ACTIVE',
        startTime: new Date(Date.now() - 3600000),
        endTime: new Date(Date.now() + 3600000),
        resultTime: new Date(Date.now() + 7200000)
      };
      Election.findById.mockResolvedValue(mockElection);

      await timeMiddleware(req, res, next);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('otpMiddleware', () => {
    test('should fail if otp is missing', async () => {
      await otpMiddleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    test('should attach the election-scoped voter for a session bound to that election', async () => {
      const electionId = new mongoose.Types.ObjectId().toString();
      req.body.electionId = electionId;
      req.user = { userId: new mongoose.Types.ObjectId().toString(), role: 'voter', electionId };
      const mockVoter = { _id: req.user.userId, electionId };
      Voter.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(mockVoter) });

      await otpMiddleware(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(req.voter).toBe(mockVoter);
      // The lookup is scoped to BOTH the voter and the requested election.
      expect(Voter.findOne.mock.calls[0][0]).toEqual(expect.objectContaining({ _id: expect.anything(), electionId: expect.anything() }));
    });

    test('should reject (403) a request for an election other than the session election', async () => {
      req.body.electionId = new mongoose.Types.ObjectId().toString();
      req.user = { userId: new mongoose.Types.ObjectId().toString(), role: 'voter', electionId: new mongoose.Types.ObjectId().toString() };
      Voter.findOne.mockClear();
      await otpMiddleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
      expect(Voter.findOne).not.toHaveBeenCalled();
    });
  });

  describe('httpsEnforcement and HSTS', () => {
    test('should redirect HTTP to HTTPS in production with ENFORCE_HTTPS', () => {
      const originalEnv = process.env.NODE_ENV;
      const originalEnforce = process.env.ENFORCE_HTTPS;
      process.env.NODE_ENV = 'production';
      process.env.ENFORCE_HTTPS = 'true';

      req.secure = false;
      req.protocol = 'http';
      req.hostname = 'test.com';
      req.originalUrl = '/api/login';
      req.get = jest.fn().mockReturnValue('http');

      httpsEnforcement(req, res, next);

      expect(res.redirect).toHaveBeenCalledWith(301, 'https://test.com/api/login');
      
      process.env.NODE_ENV = originalEnv;
      process.env.ENFORCE_HTTPS = originalEnforce;
    });

    test('should configure HSTS Strict-Transport-Security in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      hstsMiddleware(req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
      
      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('Helmet Configuration', () => {
    test('should define Content Security Policy directives', () => {
      const csp = getContentSecurityPolicy();
      expect(csp.directives).toBeDefined();
      expect(csp.directives.frameAncestors).toEqual(["'none'"]);
      expect(csp.directives.frameSrc).toEqual(["'none'"]);
    });

    test('should return helmet middleware based on env', () => {
      const middleware = getHelmetMiddleware();
      expect(middleware).toBeDefined();
    });
  });

  describe('Rate Limiter', () => {
    test('should increment rate limit requests and allow requests', async () => {
      const identifier = 'test-ip';
      const result = await checkRateLimit(identifier, 'login', RATE_LIMITS.login);
      expect(result.allowed).toBe(true);
    });
  });

  describe('Account Lockout', () => {
    test('should lock account after 5 attempts', async () => {
      const mockUser = {
        email: 'lockout@college.edu',
        failedLoginAttempts: 4,
        save: jest.fn().mockResolvedValue(true)
      };

      await recordFailedAttempt(mockUser);
      expect(mockUser.accountLocked).toBe(true);
      expect(isAccountLocked(mockUser)).toBe(true);
    });

    test('should reset attempts on success', async () => {
      const mockUser = {
        email: 'lockout@college.edu',
        failedLoginAttempts: 3,
        accountLocked: true,
        save: jest.fn().mockResolvedValue(true)
      };

      await resetFailedAttempts(mockUser);
      expect(mockUser.failedLoginAttempts).toBe(0);
      expect(mockUser.accountLocked).toBe(false);
    });
  });
});
