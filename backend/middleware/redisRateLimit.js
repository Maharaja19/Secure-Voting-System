/**
 * Rate Limiting Middleware
 *
 * Two storage modes:
 *   - Redis (REDIS_ENABLED=true and connected): counters are shared by every
 *     backend instance. INCR is performed first and the result compared to the
 *     limit, so concurrent requests cannot overshoot the limit.
 *   - In-memory (default, or when Redis is unavailable/erroring): counters live
 *     in this Node.js process. Limits are exact for a single instance (the
 *     current PM2 config runs one fork-mode instance) but are per-process if the
 *     backend is ever scaled horizontally, and reset on restart.
 *
 * Rate limiting is a throttle, not the primary brute-force control. OTP guessing
 * is bounded independently by the persistent per-voter attempt counter in
 * services/otpVerification.js, which works in both modes and on every route.
 */

const { getRedisClient } = require('../cache/redisClient');

const MINUTE = 60 * 1000;

/**
 * Rate limit configuration for different endpoints.
 * Limits are sized for campus elections where many voters share one NAT IP.
 */
const RATE_LIMITS = {
  // Generic login bucket (kept for backward compatibility)
  login: {
    windowMs: 15 * MINUTE,
    maxRequests: 5,
    message: 'Too many login attempts. Please try again later.'
  },
  // Voter login per client IP (generous: shared campus NAT)
  voterLoginIp: {
    windowMs: 15 * MINUTE,
    maxRequests: 100,
    message: 'Too many login attempts from this network. Please try again later.'
  },
  // Voter login per (email, election code): each success e-mails a new OTP
  voterLoginAccount: {
    windowMs: 15 * MINUTE,
    maxRequests: 5,
    message: 'Too many login attempts. Please try again later.'
  },
  // OTP generation (kept for backward compatibility)
  otp: {
    windowMs: 15 * MINUTE,
    maxRequests: 3,
    message: 'Too many OTP requests. Please try again later.'
  },
  // Unauthenticated OTP verification per client IP (campus NAT friendly)
  voterOtpIp: {
    windowMs: 15 * MINUTE,
    maxRequests: 200,
    message: 'Too many verification attempts from this network. Please try again later.'
  },
  // OTP verification requests per authenticated voter (throttle only;
  // guesses are hard-capped by the persistent OTP attempt counter)
  otpVerify: {
    windowMs: 15 * MINUTE,
    maxRequests: 20,
    message: 'Too many OTP verification requests. Please try again later.'
  },
  // Voting - moderate limits
  vote: {
    windowMs: 60 * MINUTE,
    maxRequests: 100,
    message: 'Too many voting requests. Please try again later.'
  },
  // Face verification / self-enrollment per voter
  face: {
    windowMs: 15 * MINUTE,
    maxRequests: 10,
    message: 'Too many face verification attempts. Please try again later.'
  },
  // Commissioner face enrollment (bulk registration of many voters)
  faceAdmin: {
    windowMs: 15 * MINUTE,
    maxRequests: 300,
    message: 'Too many face enrollment requests. Please try again later.'
  },
  // General API limits
  general: {
    windowMs: 15 * MINUTE,
    maxRequests: 100,
    message: 'Too many requests. Please try again later.'
  }
};

/* ---------------------------- in-memory store ---------------------------- */

const MAX_MEMORY_KEYS = 100000;
const memoryStore = new Map(); // key -> { count, resetAt }

const memoryIncrement = (key, windowMs) => {
  const now = Date.now();
  let entry = memoryStore.get(key);
  if (!entry || entry.resetAt <= now) {
    if (!entry && memoryStore.size >= MAX_MEMORY_KEYS) {
      pruneMemoryStore(now);
    }
    entry = { count: 0, resetAt: now + windowMs };
    memoryStore.set(key, entry);
  }
  entry.count += 1;
  return { count: entry.count, ttlSeconds: Math.max(0, Math.ceil((entry.resetAt - now) / 1000)) };
};

const pruneMemoryStore = (now = Date.now()) => {
  for (const [key, entry] of memoryStore) {
    if (entry.resetAt <= now) memoryStore.delete(key);
  }
  // Still full (sustained flood of distinct keys): drop oldest entries.
  if (memoryStore.size >= MAX_MEMORY_KEYS) {
    const excess = memoryStore.size - MAX_MEMORY_KEYS + 1000;
    let i = 0;
    for (const key of memoryStore.keys()) {
      if (i++ >= excess) break;
      memoryStore.delete(key);
    }
  }
};

const cleanupTimer = setInterval(() => pruneMemoryStore(), 5 * MINUTE);
if (cleanupTimer.unref) cleanupTimer.unref();

/* ------------------------------- helpers -------------------------------- */

const getRateLimitKey = (identifier, endpoint) => `rate_limit:${endpoint}:${identifier}`;

const redisIncrement = async (redis, key, windowMs) => {
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, Math.ceil(windowMs / 1000));
  }
  let ttl = await redis.ttl(key);
  if (ttl < 0) {
    // Key without expiry (e.g. expire failed earlier): repair it.
    await redis.expire(key, Math.ceil(windowMs / 1000));
    ttl = Math.ceil(windowMs / 1000);
  }
  return { count, ttlSeconds: ttl };
};

/**
 * Count one request for (identifier, endpoint) and report whether it is allowed.
 */
const checkRateLimit = async (identifier, endpoint, config = RATE_LIMITS[endpoint] || RATE_LIMITS.general) => {
  const key = getRateLimitKey(identifier, endpoint);
  let counted;
  let store = 'memory';

  const redis = getRedisClient();
  if (redis) {
    try {
      counted = await redisIncrement(redis, key, config.windowMs);
      store = 'redis';
    } catch (error) {
      console.warn(`Rate limit: Redis error (${error.message}); using in-memory store`);
    }
  }
  if (!counted) {
    counted = memoryIncrement(key, config.windowMs);
  }

  const allowed = counted.count <= config.maxRequests;
  return {
    allowed,
    remaining: Math.max(0, config.maxRequests - counted.count),
    resetTime: counted.ttlSeconds,
    currentCount: counted.count,
    maxRequests: config.maxRequests,
    store,
    message: allowed ? undefined : config.message
  };
};

/**
 * Rate limiting middleware factory.
 * options.keyGenerator(req) -> string|null lets a route choose its identifier
 * (default: authenticated user id, else client IP).
 */
const rateLimitMiddleware = (endpoint, options = {}) => {
  const config = options.config || RATE_LIMITS[endpoint] || RATE_LIMITS.general;
  const keyGenerator = options.keyGenerator ||
    ((req) => (req.user && req.user.userId ? `user:${req.user.userId}` : `ip:${req.ip}`));

  return async (req, res, next) => {
    try {
      const identifier = keyGenerator(req);
      if (!identifier) {
        return next();
      }

      const result = await checkRateLimit(identifier, endpoint, config);

      res.setHeader('X-RateLimit-Limit', config.maxRequests);
      res.setHeader('X-RateLimit-Remaining', result.remaining);
      res.setHeader('X-RateLimit-Reset', Math.floor(Date.now() / 1000) + (result.resetTime || 0));

      if (!result.allowed) {
        res.setHeader('Retry-After', result.resetTime || Math.ceil(config.windowMs / 1000));
        console.warn(`Rate limit exceeded for ${endpoint}`);
        return res.status(429).json({
          message: result.message || 'Too many requests',
          rateLimit: {
            limit: config.maxRequests,
            remaining: 0,
            resetTime: result.resetTime
          }
        });
      }

      return next();
    } catch (error) {
      // checkRateLimit already falls back to memory; reaching here is a bug.
      console.error('Rate limit middleware error:', error.message);
      return res.status(500).json({ message: 'Rate limiting service unavailable' });
    }
  };
};

/**
 * Reset rate limit for a specific identifier
 */
const resetRateLimit = async (identifier, endpoint) => {
  const key = getRateLimitKey(identifier, endpoint);
  memoryStore.delete(key);
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.del(key);
    } catch (error) {
      console.error('Rate limit reset error:', error.message);
      return false;
    }
  }
  return true;
};

/**
 * Get current rate limit status (does not count a request)
 */
const getRateLimitStatus = async (identifier, endpoint) => {
  const config = RATE_LIMITS[endpoint] || RATE_LIMITS.general;
  const key = getRateLimitKey(identifier, endpoint);
  let currentCount = 0;
  let resetTime = 0;
  const redis = getRedisClient();
  try {
    if (redis) {
      const current = await redis.get(key);
      currentCount = current ? parseInt(current, 10) : 0;
      resetTime = await redis.ttl(key);
    } else {
      const entry = memoryStore.get(key);
      if (entry && entry.resetAt > Date.now()) {
        currentCount = entry.count;
        resetTime = Math.ceil((entry.resetAt - Date.now()) / 1000);
      }
    }
  } catch (error) {
    console.error('Rate limit status error:', error.message);
    return null;
  }
  return {
    endpoint,
    identifier,
    currentCount,
    maxRequests: config.maxRequests,
    remaining: Math.max(0, config.maxRequests - currentCount),
    resetTime
  };
};

/** Test helper: clear the in-memory store. */
const _resetMemoryStore = () => memoryStore.clear();

module.exports = {
  rateLimitMiddleware,
  resetRateLimit,
  getRateLimitStatus,
  RATE_LIMITS,
  checkRateLimit,
  _resetMemoryStore
};
