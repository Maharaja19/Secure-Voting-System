/**
 * Redis-based Rate Limiting Middleware
 * Provides distributed rate limiting for critical APIs
 */

const { getRedisClient } = require('../cache/redisClient');

/**
 * Rate limit configuration for different endpoints
 */
const RATE_LIMITS = {
  // Login endpoints - stricter limits
  login: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 5,
    message: 'Too many login attempts. Please try again later.'
  },
  // OTP generation - very strict
  otp: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 3,
    message: 'Too many OTP requests. Please try again later.'
  },
  // Voting - moderate limits
  vote: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 100,
    message: 'Too many voting requests. Please try again later.'
  },
  // Face verification - strict limits
  face: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 10,
    message: 'Too many face verification attempts. Please try again later.'
  },
  // General API limits
  general: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 100,
    message: 'Too many requests. Please try again later.'
  }
};

/**
 * Get Redis client or null if not available
 */
const getRedis = () => {
  const redis = getRedisClient();
  if (!redis) {
    console.warn('Redis not available for rate limiting');
  }
  return redis;
};

/**
 * Generate rate limit key
 */
const getRateLimitKey = (identifier, endpoint) => {
  return `rate_limit:${endpoint}:${identifier}`;
};

/**
 * Check rate limit
 */
const checkRateLimit = async (identifier, endpoint, config) => {
  try {
    const redis = getRedis();
    
    // If Redis is not available, skip rate limiting in development
    // In production, this should fail closed
    if (!redis) {
      if (process.env.NODE_ENV === 'production') {
        return { allowed: false, message: 'Rate limiting service unavailable' };
      }
      return { allowed: true, remaining: config.maxRequests };
    }

    const key = getRateLimitKey(identifier, endpoint);
    
    // Get current count
    const current = await redis.get(key);
    const count = current ? parseInt(current) : 0;

    if (count >= config.maxRequests) {
      const ttl = await redis.ttl(key);
      return { 
        allowed: false, 
        remaining: 0,
        resetTime: ttl,
        message: config.message 
      };
    }

    // Increment counter
    const newCount = await redis.incr(key);
    
    // Set expiry on first request
    if (newCount === 1) {
      await redis.expire(key, config.windowMs / 1000);
    }

    const remaining = config.maxRequests - newCount;
    const ttl = await redis.ttl(key);

    return { 
      allowed: true, 
      remaining,
      resetTime: ttl,
      currentCount: newCount,
      maxRequests: config.maxRequests
    };

  } catch (error) {
    console.error('Rate limit check error:', error);
    // Fail closed in production
    if (process.env.NODE_ENV === 'production') {
      return { allowed: false, message: 'Rate limiting service unavailable' };
    }
    return { allowed: true };
  }
};

/**
 * Rate limiting middleware factory
 */
const rateLimitMiddleware = (endpoint, options = {}) => {
  const config = options.config || RATE_LIMITS[endpoint] || RATE_LIMITS.general;
  
  return async (req, res, next) => {
    try {
      // Get identifier (IP address or user ID)
      const identifier = req.user?.userId || req.ip || req.connection.remoteAddress;
      
      if (!identifier) {
        return next(); // No identifier, skip rate limiting
      }

      // Check rate limit
      const result = await checkRateLimit(identifier, endpoint, config);

      // Add rate limit headers
      res.setHeader('X-RateLimit-Limit', config.maxRequests);
      res.setHeader('X-RateLimit-Remaining', result.remaining || 0);
      if (result.resetTime !== undefined) {
        res.setHeader('X-RateLimit-Reset', Math.floor(Date.now() / 1000) + result.resetTime);
      }

      if (!result.allowed) {
        console.warn(`Rate limit exceeded for ${endpoint} by ${identifier}`);
        return res.status(429).json({
          message: result.message || 'Too many requests',
          rateLimit: {
            limit: config.maxRequests,
            remaining: 0,
            resetTime: result.resetTime
          }
        });
      }

      next();

    } catch (error) {
      console.error('Rate limit middleware error:', error);
      // Fail closed in production
      if (process.env.NODE_ENV === 'production') {
        return res.status(500).json({ message: 'Rate limiting service unavailable' });
      }
      next();
    }
  };
};

/**
 * Reset rate limit for a specific identifier
 */
const resetRateLimit = async (identifier, endpoint) => {
  try {
    const redis = getRedis();
    if (!redis) {
      return false;
    }

    const key = getRateLimitKey(identifier, endpoint);
    await redis.del(key);
    
    console.log(`Rate limit reset for ${endpoint} identifier ${identifier}`);
    return true;

  } catch (error) {
    console.error('Rate limit reset error:', error);
    return false;
  }
};

/**
 * Get current rate limit status
 */
const getRateLimitStatus = async (identifier, endpoint) => {
  try {
    const redis = getRedis();
    if (!redis) {
      return null;
    }

    const key = getRateLimitKey(identifier, endpoint);
    const current = await redis.get(key);
    const ttl = await redis.ttl(key);

    const config = RATE_LIMITS[endpoint] || RATE_LIMITS.general;

    return {
      endpoint,
      identifier,
      currentCount: current ? parseInt(current) : 0,
      maxRequests: config.maxRequests,
      remaining: config.maxRequests - (current ? parseInt(current) : 0),
      resetTime: ttl
    };

  } catch (error) {
    console.error('Rate limit status error:', error);
    return null;
  }
};

module.exports = {
  rateLimitMiddleware,
  resetRateLimit,
  getRateLimitStatus,
  RATE_LIMITS,
  checkRateLimit
};
