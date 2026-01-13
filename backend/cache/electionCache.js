const { getRedisClient } = require('./redisClient');

// Cache keys prefixes
const CACHE_PREFIXES = {
  ELECTION_STATUS: 'election:status:',
  ELECTION_RESULTS: 'election:results:',
  ELECTION_STATS: 'election:stats:',
  VOTER_ELIGIBILITY: 'voter:eligibility:'
};

// Default TTL values (in seconds)
const DEFAULT_TTL = {
  STATUS: 60,      // 1 minute for status updates
  RESULTS: 300,    // 5 minutes for results (change when results published)
  STATS: 120,      // 2 minutes for statistics
  VOTER: 3600      // 1 hour for voter eligibility
};

// Cache election status
const cacheElectionStatus = async (electionId, statusData, ttl = DEFAULT_TTL.STATUS) => {
  try {
    const key = `${CACHE_PREFIXES.ELECTION_STATUS}${electionId}`;
    const client = getRedisClient();
        if (client) {
          await client.setEx(key, ttl, JSON.stringify(statusData));
        }
    console.log(`Cached election status for ${electionId}, TTL: ${ttl}s`);
  } catch (error) {
    console.error('Error caching election status:', error);
  }
};

// Get cached election status
const getCachedElectionStatus = async (electionId) => {
  try {
    const key = `${CACHE_PREFIXES.ELECTION_STATUS}${electionId}`;
    const client = getRedisClient();
    if (client) {
      const cachedData = await client.get(key);
      return cachedData ? JSON.parse(cachedData) : null;
    }
    return null;
  } catch (error) {
    console.error('Error getting cached election status:', error);
    return null;
  }
};

// Cache election results
const cacheElectionResults = async (electionId, resultsData, ttl = DEFAULT_TTL.RESULTS) => {
  try {
    const key = `${CACHE_PREFIXES.ELECTION_RESULTS}${electionId}`;
    const client = getRedisClient();
        if (client) {
          await client.setEx(key, ttl, JSON.stringify(resultsData));
        }
    console.log(`Cached election results for ${electionId}, TTL: ${ttl}s`);
  } catch (error) {
    console.error('Error caching election results:', error);
  }
};

// Get cached election results
const getCachedElectionResults = async (electionId) => {
  try {
    const key = `${CACHE_PREFIXES.ELECTION_RESULTS}${electionId}`;
    const client = getRedisClient();
    if (client) {
      const cachedData = await client.get(key);
      return cachedData ? JSON.parse(cachedData) : null;
    }
    return null;
  } catch (error) {
    console.error('Error getting cached election results:', error);
    return null;
  }
};

// Cache election statistics
const cacheElectionStats = async (electionId, statsData, ttl = DEFAULT_TTL.STATS) => {
  try {
    const key = `${CACHE_PREFIXES.ELECTION_STATS}${electionId}`;
    const client = getRedisClient();
        if (client) {
          await client.setEx(key, ttl, JSON.stringify(statsData));
        }
    console.log(`Cached election stats for ${electionId}, TTL: ${ttl}s`);
  } catch (error) {
    console.error('Error caching election stats:', error);
  }
};

// Get cached election statistics
const getCachedElectionStats = async (electionId) => {
  try {
    const key = `${CACHE_PREFIXES.ELECTION_STATS}${electionId}`;
    const client = getRedisClient();
    if (client) {
      const cachedData = await client.get(key);
      return cachedData ? JSON.parse(cachedData) : null;
    }
    return null;
  } catch (error) {
    console.error('Error getting cached election stats:', error);
    return null;
  }
};

// Cache voter eligibility
const cacheVoterEligibility = async (voterId, electionId, eligibilityData, ttl = DEFAULT_TTL.VOTER) => {
  try {
    const key = `${CACHE_PREFIXES.VOTER_ELIGIBILITY}${voterId}:${electionId}`;
    const client = getRedisClient();
        if (client) {
          await client.setEx(key, ttl, JSON.stringify(eligibilityData));
        }
    console.log(`Cached voter eligibility for ${voterId} in election ${electionId}, TTL: ${ttl}s`);
  } catch (error) {
    console.error('Error caching voter eligibility:', error);
  }
};

// Get cached voter eligibility
const getCachedVoterEligibility = async (voterId, electionId) => {
  try {
    const key = `${CACHE_PREFIXES.VOTER_ELIGIBILITY}${voterId}:${electionId}`;
    const client = getRedisClient();
    if (client) {
      const cachedData = await client.get(key);
      return cachedData ? JSON.parse(cachedData) : null;
    }
    return null;
  } catch (error) {
    console.error('Error getting cached voter eligibility:', error);
    return null;
  }
};

// Invalidate election status cache
const invalidateElectionStatusCache = async (electionId) => {
  try {
    const key = `${CACHE_PREFIXES.ELECTION_STATUS}${electionId}`;
    const client = getRedisClient();
    if (client) {
      await client.del(key);
    }
    console.log(`Invalidated election status cache for ${electionId}`);
  } catch (error) {
    console.error('Error invalidating election status cache:', error);
  }
};

// Invalidate election results cache
const invalidateElectionResultsCache = async (electionId) => {
  try {
    const key = `${CACHE_PREFIXES.ELECTION_RESULTS}${electionId}`;
    const client = getRedisClient();
    if (client) {
      await client.del(key);
    }
    console.log(`Invalidated election results cache for ${electionId}`);
  } catch (error) {
    console.error('Error invalidating election results cache:', error);
  }
};

// Invalidate all caches for an election
const invalidateElectionCaches = async (electionId) => {
  try {
    await invalidateElectionStatusCache(electionId);
    await invalidateElectionResultsCache(electionId);
    
    // Also invalidate stats cache
    const statsKey = `${CACHE_PREFIXES.ELECTION_STATS}${electionId}`;
    const client = getRedisClient();
        if (client) {
          await client.del(statsKey);
        }
    
    console.log(`Invalidated all caches for election ${electionId}`);
  } catch (error) {
    console.error('Error invalidating election caches:', error);
  }
};

// Get all cache keys for an election
const getElectionCacheKeys = async (electionId) => {
  try {
    // Note: Redis SCAN is not ideal for production but works for our use case
    const pattern = `election:*:${electionId}*`;
    // This is a simplified version - in production, you'd use SCAN with MATCH
    console.log(`Cache keys pattern for election ${electionId}: ${pattern}`);
  } catch (error) {
    console.error('Error getting election cache keys:', error);
  }
};

module.exports = {
  CACHE_PREFIXES,
  DEFAULT_TTL,
  cacheElectionStatus,
  getCachedElectionStatus,
  cacheElectionResults,
  getCachedElectionResults,
  cacheElectionStats,
  getCachedElectionStats,
  cacheVoterEligibility,
  getCachedVoterEligibility,
  invalidateElectionStatusCache,
  invalidateElectionResultsCache,
  invalidateElectionCaches,
  getElectionCacheKeys
};