/**
 * Helmet Security Headers Configuration
 * Provides comprehensive security headers for production deployment
 */

const helmet = require('helmet');

/**
 * Content Security Policy Configuration
 * Restricts resources the browser is allowed to load
 */
const getContentSecurityPolicy = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  
  return {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      imgSrc: ["'self'", "data:", "https:"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],  // Prevent clickjacking
      objectSrc: ["'none'"],  // Prevent plugin execution
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],  // Prevent embedding
      upgradeInsecureRequests: isProduction ? [] : null,  // Upgrade HTTP to HTTPS
    },
  };
};

/**
 * Helmet Configuration
 * Applies comprehensive security headers
 */
const helmetConfig = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: getContentSecurityPolicy().directives
  },
  hsts: {
    maxAge: 31536000,  // 1 year
    includeSubDomains: true,
    preload: true
  },
  xssFilter: true,  // Enable XSS filter
  noSniff: true,   // Prevent MIME type sniffing
  referrerPolicy: {
    policy: ['strict-origin-when-cross-origin']
  },
  frameguard: {
    action: 'deny'  // Prevent clickjacking
  },
  permittedCrossDomainPolicies: {
    permittedPolicies: 'none'
  },
  ieNoOpen: true,  // Prevent IE from opening downloads directly
  noCache: process.env.NODE_ENV === 'production',  // Disable caching in production
});

/**
 * Development Helmet Configuration
 * Less strict for development
 */
const helmetDevConfig = helmet({
  contentSecurityPolicy: false,  // Disable CSP in development
  hsts: false,  // Disable HSTS in development
});

/**
 * Get appropriate helmet configuration based on environment
 */
const getHelmetMiddleware = () => {
  if (process.env.NODE_ENV === 'production') {
    return helmetConfig;
  }
  return helmetDevConfig;
};

module.exports = {
  helmetConfig,
  helmetDevConfig,
  getHelmetMiddleware,
  getContentSecurityPolicy
};
