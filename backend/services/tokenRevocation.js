/**
 * Token Revocation Service
 * Manages JWT token revocation using Redis blacklist
 */

const jwt = require('jsonwebtoken');
const { getRedisClient } = require('../cache/redisClient');

const TOKEN_BLACKLIST_PREFIX = 'revoked_token:';
const USER_TOKENS_PREFIX = 'user_tokens:';

/**
 * Get Redis client or null if not available
 */
const getRedis = () => {
  const redis = getRedisClient();
  if (!redis) {
    console.warn('Redis not available for token revocation');
  }
  return redis;
};

/**
 * Revoke a JWT token
 * @param {string} token - JWT token to revoke
 * @param {string} reason - Reason for revocation
 */
const revokeToken = async (token, reason = 'logout') => {
  try {
    const redis = getRedis();
    if (!redis) {
      console.warn('Cannot revoke token: Redis not available');
      return false;
    }

    // Decode token to get expiry time
    const decoded = jwt.decode(token);
    if (!decoded) {
      return false;
    }

    // Calculate remaining TTL (time to live)
    const now = Date.now() / 1000;
    const ttl = (decoded.exp || now + 86400) - now; // Default to 24 hours if no exp
    
    // If token is already expired, no need to revoke
    if (ttl <= 0) {
      return true;
    }

    // Add to blacklist with TTL matching token expiry
    const key = `${TOKEN_BLACKLIST_PREFIX}${token}`;
    await redis.setEx(key, Math.ceil(ttl), JSON.stringify({
      revokedAt: new Date().toISOString(),
      reason: reason,
      userId: decoded.userId,
      role: decoded.role
    }));

    console.log(`Token revoked for user ${decoded.userId} (${decoded.role}), reason: ${reason}`);
    return true;

  } catch (error) {
    console.error('Token revocation error:', error);
    return false;
  }
};

/**
 * Check if a token is revoked
 * @param {string} token - JWT token to check
 */
const isTokenRevoked = async (token) => {
  try {
    const redis = getRedis();
    if (!redis) {
      // If Redis is not available, we cannot check revocation
      // In production, this should fail closed
      return process.env.NODE_ENV === 'production';
    }

    const key = `${TOKEN_BLACKLIST_PREFIX}${token}`;
    const result = await redis.get(key);
    
    return result !== null;
  } catch (error) {
    console.error('Token revocation check error:', error);
    // Fail closed in production
    return process.env.NODE_ENV === 'production';
  }
};

/**
 * Revoke all tokens for a user
 * @param {string} userId - User ID
 * @param {string} reason - Reason for revocation
 */
const revokeAllUserTokens = async (userId, reason = 'admin') => {
  try {
    const redis = getRedis();
    if (!redis) {
      console.warn('Cannot revoke user tokens: Redis not available');
      return false;
    }

    // Get all user tokens
    const userTokensKey = `${USER_TOKENS_PREFIX}${userId}`;
    const tokens = await redis.sMembers(userTokensKey);

    if (tokens.length === 0) {
      console.log(`No active tokens found for user ${userId}`);
      return true;
    }

    // Revoke each token
    for (const token of tokens) {
      await revokeToken(token, reason);
    }

    // Clear the user tokens set
    await redis.del(userTokensKey);

    console.log(`All tokens revoked for user ${userId}, reason: ${reason}, count: ${tokens.length}`);
    return true;

  } catch (error) {
    console.error('User token revocation error:', error);
    return false;
  }
};

/**
 * Track active token for a user
 * @param {string} token - JWT token
 * @param {string} userId - User ID
 */
const trackToken = async (token, userId) => {
  try {
    const redis = getRedis();
    if (!redis) {
      return false;
    }

    const userTokensKey = `${USER_TOKENS_PREFIX}${userId}`;
    await redis.sAdd(userTokensKey, token);
    
    // Set expiry on the set (same as token expiry)
    const decoded = jwt.decode(token);
    if (decoded && decoded.exp) {
      const now = Date.now() / 1000;
      const ttl = decoded.exp - now;
      if (ttl > 0) {
        await redis.expire(userTokensKey, Math.ceil(ttl));
      }
    }

    return true;
  } catch (error) {
    console.error('Token tracking error:', error);
    return false;
  }
};

/**
 * Remove token from user's active tokens (for logout)
 * @param {string} token - JWT token
 * @param {string} userId - User ID
 */
const removeTokenFromUser = async (token, userId) => {
  try {
    const redis = getRedis();
    if (!redis) {
      return false;
    }

    const userTokensKey = `${USER_TOKENS_PREFIX}${userId}`;
    await redis.sRem(userTokensKey, token);

    return true;
  } catch (error) {
    console.error('Token removal error:', error);
    return false;
  }
};

/**
 * Get number of active tokens for a user
 * @param {string} userId - User ID
 */
const getActiveTokenCount = async (userId) => {
  try {
    const redis = getRedis();
    if (!redis) {
      return 0;
    }

    const userTokensKey = `${USER_TOKENS_PREFIX}${userId}`;
    const count = await redis.sCard(userTokensKey);
    
    return count;
  } catch (error) {
    console.error('Active token count error:', error);
    return 0;
  }
};

/**
 * Cleanup expired tokens from user set
 * This should be run periodically
 */
const cleanupExpiredTokens = async () => {
  try {
    const redis = getRedis();
    if (!redis) {
      return;
    }

    // Scan for user token keys
    const keys = await redis.keys(`${USER_TOKENS_PREFIX}*`);
    
    for (const key of keys) {
      const tokens = await redis.sMembers(key);
      const validTokens = [];

      for (const token of tokens) {
        try {
          const decoded = jwt.decode(token);
          if (decoded && decoded.exp) {
            const now = Date.now() / 1000;
            if (decoded.exp > now) {
              validTokens.push(token);
            } else {
              // Remove expired token from set
              await redis.sRem(key, token);
            }
          }
        } catch (error) {
          // Invalid token, remove from set
          await redis.sRem(key, token);
        }
      }

      // Update the set with only valid tokens
      if (validTokens.length > 0) {
        await redis.del(key);
        await redis.sAdd(key, ...validTokens);
      } else {
        // No valid tokens, remove the set
        await redis.del(key);
      }
    }

    console.log(`Token cleanup completed, processed ${keys.length} users`);

  } catch (error) {
    console.error('Token cleanup error:', error);
  }
};

module.exports = {
  revokeToken,
  isTokenRevoked,
  revokeAllUserTokens,
  trackToken,
  removeTokenFromUser,
  getActiveTokenCount,
  cleanupExpiredTokens,
  TOKEN_BLACKLIST_PREFIX,
  USER_TOKENS_PREFIX
};
