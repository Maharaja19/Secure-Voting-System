/**
 * HTTPS Enforcement Middleware
 * Enforces HTTPS in production and secure cookie settings
 */

const httpsEnforcement = (req, res, next) => {
  // Only enforce in production
  if (process.env.NODE_ENV === 'production') {
    // Check if the request is already HTTPS (from reverse proxy or direct)
    const isHttps = req.secure || 
                   req.protocol === 'https' || 
                   req.get('X-Forwarded-Proto') === 'https';
    
    if (!isHttps && process.env.ENFORCE_HTTPS === 'true') {
      // Redirect to HTTPS
      const httpsUrl = `https://${req.hostname}${req.originalUrl}`;
      return res.redirect(301, httpsUrl);
    }
  }
  
  next();
};

/**
 * Secure Cookie Configuration
 * Returns secure cookie settings based on environment
 */
const getSecureCookieOptions = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  
  return {
    secure: isProduction, // HTTPS only in production
    httpOnly: true,      // Not accessible via JavaScript
    sameSite: 'strict',  // CSRF protection
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    domain: process.env.COOKIE_DOMAIN || undefined
  };
};

/**
 * HSTS Configuration for Production
 * HTTP Strict Transport Security header
 */
const hstsMiddleware = (req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    // HSTS with 1 year max-age, include subdomains, preload
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  next();
};

module.exports = {
  httpsEnforcement,
  getSecureCookieOptions,
  hstsMiddleware
};
