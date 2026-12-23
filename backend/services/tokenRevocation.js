/**
 * Token revocation backed by MongoDB (no Redis required).
 *
 * - Only the token identifier (jti) is stored, never the JWT itself.
 * - Entries expire with the token (TTL index on expiresAt).
 * - isTokenRevoked() THROWS if the check cannot be performed; callers must
 *   fail closed (authMiddleware answers 503).
 */

const RevokedToken = require('../models/RevokedToken');

const MAX_FALLBACK_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Revoke a verified token payload.
 * @param {{jti: string, exp?: number, userId?: string}} payload  verified JWT claims
 * @param {string} reason
 * @returns {Promise<boolean>}
 */
const revokeToken = async (payload, reason = 'logout') => {
  if (!payload || typeof payload.jti !== 'string' || !payload.jti) {
    return false;
  }
  const expiresAt = payload.exp
    ? new Date(payload.exp * 1000)
    : new Date(Date.now() + MAX_FALLBACK_TTL_MS);
  await RevokedToken.updateOne(
    { jti: payload.jti },
    { $setOnInsert: { jti: payload.jti, userId: payload.userId ? String(payload.userId) : null, reason, expiresAt } },
    { upsert: true }
  );
  return true;
};

/**
 * @param {string} jti
 * @returns {Promise<boolean>} true if revoked
 * @throws if the denylist cannot be queried (fail closed)
 */
const isTokenRevoked = async (jti) => {
  if (typeof jti !== 'string' || !jti) {
    return true; // tokens without an identifier are never accepted
  }
  const hit = await RevokedToken.exists({ jti });
  return Boolean(hit);
};

module.exports = {
  revokeToken,
  isTokenRevoked
};
