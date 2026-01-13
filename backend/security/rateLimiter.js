const rateLimit = require('express-rate-limit');

// Rate limiter for authentication endpoints
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 auth attempts per window
  message: {
    status: 429,
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many authentication attempts, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.headers['x-forwarded-for'] || req.ip;
  },
  skip: (req) => {
    // Skip rate limiting for health checks and other non-sensitive endpoints
    return req.path === '/health' || req.path === '/api/health';
  }
});

// Rate limiter for OTP endpoints
const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 3, // Limit each IP to 3 OTP requests per window (prevents OTP spam)
  message: {
    status: 429,
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many OTP requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.headers['x-forwarded-for'] || req.ip;
  }
});

// Rate limiter for voting endpoints
const votingRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 2, // Limit each IP to 2 voting requests per window (prevents voting spam)
  message: {
    status: 429,
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many voting requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.headers['x-forwarded-for'] || req.ip;
  }
});

// Rate limiter for sensitive admin endpoints
const adminRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 admin requests per window
  message: {
    status: 429,
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many admin requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.headers['x-forwarded-for'] || req.ip;
  }
});

// Memory store for tracking rate limits (in production, use Redis)
const rateLimitStore = {
  attempts: new Map(),
  resetTimes: new Map(),
  
  getAttempts: (key) => {
    const now = Date.now();
    const resetTime = rateLimitStore.resetTimes.get(key);
    
    if (resetTime && now > resetTime) {
      // Reset window has passed, clear attempts
      rateLimitStore.attempts.delete(key);
      rateLimitStore.resetTimes.delete(key);
      return 0;
    }
    
    return rateLimitStore.attempts.get(key) || 0;
  },
  
  addAttempt: (key, windowMs) => {
    const attempts = rateLimitStore.getAttempts(key);
    rateLimitStore.attempts.set(key, attempts + 1);
    
    if (!rateLimitStore.resetTimes.get(key)) {
      rateLimitStore.resetTimes.set(key, Date.now() + windowMs);
    }
  }
};

// Custom rate limiting middleware for specific use cases
const customRateLimiter = (windowMs, max, message) => {
  return (req, res, next) => {
    const key = req.headers['x-forwarded-for'] || req.ip;
    const attempts = rateLimitStore.getAttempts(key);
    
    if (attempts >= max) {
      return res.status(429).json({
        status: 429,
        error: 'RATE_LIMIT_EXCEEDED',
        message: message || 'Too many requests, please try again later'
      });
    }
    
    rateLimitStore.addAttempt(key, windowMs);
    next();
  };
};

module.exports = {
  authRateLimiter,
  otpRateLimiter,
  votingRateLimiter,
  adminRateLimiter,
  customRateLimiter
};