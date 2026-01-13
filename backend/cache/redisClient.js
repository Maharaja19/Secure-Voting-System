const redis = require('redis');

let redisClient = null;

const initRedis = async () => {
  try {
    redisClient = redis.createClient({
      url: process.env.REDIS_URL || `redis://${process.env.REDIS_HOST || '127.0.0.1'}:${process.env.REDIS_PORT || '6379'}`
    });

    redisClient.on('error', (err) => {
      console.warn('Redis unavailable, continuing without cache');
    });

    await redisClient.connect();
    console.log('Redis connected successfully');
  } catch (err) {
    console.warn('Redis not running, cache disabled');
    redisClient = null;
  }
};

const getRedisClient = () => redisClient;

module.exports = {
  initRedis,
  getRedisClient
};