const rateLimit = require('express-rate-limit');

// Rate limiter for general requests
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  keyGenerator: (req) => {
    return req.headers['x-forwarded-for'] || req.ip;
  },
  message: {
    status: 429,
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests, please try again later'
  },
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
});

// More restrictive rate limiter for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 requests per windowMs for auth
  keyGenerator: (req) => {
    return req.headers['x-forwarded-for'] || req.ip;
  },
  message: {
    status: 429,
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many authentication attempts, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Specific rate limiter for voting endpoints
const votingLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 2, // Limit each IP to 2 voting requests per windowMs (prevents spam voting)
  keyGenerator: (req) => {
    return req.headers['x-forwarded-for'] || req.ip;
  },
  message: {
    status: 429,
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many voting requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Middleware function to apply appropriate rate limiting based on route
const applyRateLimit = (req, res, next) => {
  // Apply different rate limits based on the route
  if (req.path.includes('/auth') || req.path.includes('/login')) {
    return authLimiter(req, res, next);
  } else if (req.path.includes('/vote') || req.path.includes('/batch-vote')) {
    return votingLimiter(req, res, next);
  } else {
    return generalLimiter(req, res, next);
  }
};

module.exports = applyRateLimit;