/**
 * Security configuration helpers (Phase 1 remediation).
 *
 * - CORS: explicit allow-list built from environment configuration.
 * - Session: production refuses to start without a strong SESSION_SECRET.
 * - JWT: production refuses to start with a weak JWT_SECRET.
 *
 * Secret values are never logged; only their presence/strength is reported.
 */

const DEV_DEFAULT_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const MIN_SECRET_LENGTH = 32;

// Values copied from .env.example / docs that must never be accepted as real secrets.
const KNOWN_PLACEHOLDER_SECRETS = new Set([
  'fallback_secret_key',
  'replace-with-long-random-string-min-32-chars',
  'changeme',
  'secret'
]);

const isProduction = () => process.env.NODE_ENV === 'production';

const normalizeOrigin = (value) => {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin; // scheme://host[:port], no path
  } catch {
    return null;
  }
};

/**
 * Build the CORS allow-list.
 *   CORS_ALLOWED_ORIGINS: comma-separated list of extra origins.
 *   CLIENT_URL:           primary frontend origin.
 * Localhost dev origins are only included outside production.
 */
const getAllowedOrigins = () => {
  const configured = [
    process.env.CLIENT_URL,
    ...(process.env.CORS_ALLOWED_ORIGINS || '').split(',')
  ]
    .map(normalizeOrigin)
    .filter(Boolean);

  const origins = isProduction() ? configured : [...DEV_DEFAULT_ORIGINS, ...configured];
  return [...new Set(origins)];
};

/**
 * CORS options for the `cors` package.
 *
 * - Requests without an Origin header (same-origin GETs, curl, health checks,
 *   server-to-server calls) are not CORS requests; the browser enforces nothing
 *   for them, so no CORS headers are added and the request proceeds to normal
 *   authentication. This does NOT grant any credentials-bearing cross-origin access.
 * - Requests with an Origin outside the allow-list receive no
 *   Access-Control-Allow-* headers, so browsers block the response and the
 *   credentialed request cannot be read by the foreign origin.
 */
const buildCorsOptions = (allowedOrigins = getAllowedOrigins()) => ({
  origin: (origin, callback) => {
    if (!origin) return callback(null, false);
    const normalized = normalizeOrigin(origin);
    return callback(null, Boolean(normalized && allowedOrigins.includes(normalized)));
  },
  credentials: true
});

/**
 * Express middleware that rejects (403) state-changing/preflight requests from
 * origins outside the allow-list. Browsers already refuse to expose responses,
 * but a simple POST would still reach the handler; this stops it server-side.
 */
const rejectUntrustedOrigins = (allowedOrigins = getAllowedOrigins()) => (req, res, next) => {
  const origin = req.headers.origin;
  if (!origin) return next();
  const normalized = normalizeOrigin(origin);
  if (normalized && allowedOrigins.includes(normalized)) return next();
  return res.status(403).json({ message: 'Origin not allowed' });
};

const isWeakSecret = (secret) =>
  !secret ||
  typeof secret !== 'string' ||
  secret.length < MIN_SECRET_LENGTH ||
  KNOWN_PLACEHOLDER_SECRETS.has(secret.trim().toLowerCase());

/**
 * Resolve the express-session secret.
 * Production: throws if SESSION_SECRET is missing or weak (fail closed at startup).
 * Development/test: uses SESSION_SECRET if set, otherwise a random per-process
 * secret (sessions do not survive restarts, which is acceptable for development).
 */
const getSessionSecret = () => {
  const secret = process.env.SESSION_SECRET;
  if (isProduction()) {
    if (isWeakSecret(secret)) {
      throw new Error(
        `SESSION_SECRET must be set to a random value of at least ${MIN_SECRET_LENGTH} characters in production`
      );
    }
    return secret;
  }
  if (secret) return secret;
  return require('crypto').randomBytes(48).toString('hex');
};

/**
 * Production: refuse a weak JWT_SECRET (missing is already rejected in config/jwt.js).
 */
const assertJwtSecretStrength = () => {
  if (isProduction() && isWeakSecret(process.env.JWT_SECRET)) {
    throw new Error(
      `JWT_SECRET must be a random value of at least ${MIN_SECRET_LENGTH} characters in production`
    );
  }
};

/* ------------------------------------------------------------------------
 * Trusted proxies / client IP (Phase 1, M4)
 *
 * Topology: browser -> CloudFront -> nginx (127.0.0.1) -> Node.
 * Express walks X-Forwarded-For from the right and stops at the first address
 * that is NOT trusted; that address becomes req.ip (used by rate limiting).
 *   - Trusting only loopback makes req.ip the CloudFront EDGE address, so all
 *     viewers routed through one edge share a rate-limit bucket.
 *   - Trusting "true" or a hop count lets anyone who reaches nginx/Node
 *     directly forge req.ip via X-Forwarded-For. Both are rejected.
 * Correct configuration: trust loopback (nginx) + CloudFront's published
 * ranges, supplied as a file (TRUST_PROXY_CLOUDFRONT_RANGES_FILE) in AWS
 * ip-ranges.json format (service CLOUDFRONT) or as a JSON array of CIDRs.
 * Client-supplied X-Forwarded-For entries end up LEFT of the viewer address
 * CloudFront appends, so they are never reached. Requests that bypass
 * CloudFront are keyed on the bypassing client's own address.
 * ---------------------------------------------------------------------- */
const net = require('net');
const fs = require('fs');

const TRUST_KEYWORDS = new Set(['loopback', 'linklocal', 'uniquelocal']);

const isValidIpOrCidr = (value) => {
  if (typeof value !== 'string') return false;
  const [ip, bits, extra] = value.split('/');
  if (extra !== undefined) return false;
  const family = net.isIP(ip);
  if (!family) return false;
  if (bits === undefined) return true;
  if (!/^\d{1,3}$/.test(bits)) return false;
  const n = Number(bits);
  return n >= 0 && n <= (family === 4 ? 32 : 128);
};

const loadCloudFrontRanges = (file) => {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`TRUST_PROXY_CLOUDFRONT_RANGES_FILE could not be read as JSON (${err.code || err.name})`);
  }
  let ranges;
  if (Array.isArray(parsed)) {
    ranges = parsed;
  } else if (parsed && Array.isArray(parsed.prefixes)) {
    // AWS https://ip-ranges.amazonaws.com/ip-ranges.json
    ranges = [
      ...parsed.prefixes.filter((p) => p.service === 'CLOUDFRONT').map((p) => p.ip_prefix),
      ...(parsed.ipv6_prefixes || []).filter((p) => p.service === 'CLOUDFRONT').map((p) => p.ipv6_prefix)
    ];
  } else {
    throw new Error('TRUST_PROXY_CLOUDFRONT_RANGES_FILE has an unsupported format');
  }
  const invalid = ranges.filter((r) => !isValidIpOrCidr(r));
  if (invalid.length > 0) {
    throw new Error(`TRUST_PROXY_CLOUDFRONT_RANGES_FILE contains ${invalid.length} invalid entr${invalid.length === 1 ? 'y' : 'ies'}`);
  }
  if (ranges.length === 0) {
    throw new Error('TRUST_PROXY_CLOUDFRONT_RANGES_FILE contains no CloudFront ranges');
  }
  return [...new Set(ranges)];
};

/**
 * Build the Express "trust proxy" value. Throws on spoofable or malformed
 * configuration (startup fails closed).
 * @returns {false|string[]} list of trusted keywords / IPs / CIDRs
 */
const buildTrustProxy = (env = process.env) => {
  const raw = (env.TRUST_PROXY === undefined || env.TRUST_PROXY === '' ? 'loopback' : String(env.TRUST_PROXY)).trim();
  if (/^(true|\*)$/i.test(raw) || /^\d+$/.test(raw)) {
    throw new Error('TRUST_PROXY must list trusted proxy addresses (keywords, IPs or CIDRs); "true", "*" and hop counts allow X-Forwarded-For spoofing');
  }
  if (/^false$/i.test(raw)) {
    if (env.TRUST_PROXY_CLOUDFRONT_RANGES_FILE) {
      throw new Error('TRUST_PROXY=false conflicts with TRUST_PROXY_CLOUDFRONT_RANGES_FILE');
    }
    return false;
  }
  const entries = raw.split(',').map((e) => e.trim()).filter(Boolean);
  const bad = entries.filter((e) => !TRUST_KEYWORDS.has(e) && !isValidIpOrCidr(e));
  if (bad.length > 0) {
    throw new Error(`TRUST_PROXY contains ${bad.length} invalid entr${bad.length === 1 ? 'y' : 'ies'}`);
  }
  const ranges = env.TRUST_PROXY_CLOUDFRONT_RANGES_FILE
    ? loadCloudFrontRanges(env.TRUST_PROXY_CLOUDFRONT_RANGES_FILE)
    : [];
  return [...entries, ...ranges];
};

module.exports = {
  buildTrustProxy,
  isValidIpOrCidr,
  getAllowedOrigins,
  buildCorsOptions,
  rejectUntrustedOrigins,
  getSessionSecret,
  assertJwtSecretStrength,
  isWeakSecret,
  normalizeOrigin,
  MIN_SECRET_LENGTH
};
