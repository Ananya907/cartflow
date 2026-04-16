/**
 * Redis Configuration — ioredis client setup
 *
 * We create TWO Redis clients:
 *   1. `redis`     — Main client for all read/write operations
 *   2. `redisSub`  — Dedicated Pub/Sub subscriber (a subscribed client
 *                     can't issue normal commands in ioredis)
 *
 * Both clients share the same connection options and include
 * error handling + graceful shutdown logic.
 */

const Redis = require("ioredis");

const redisOptions = {
  host: process.env.REDIS_HOST || "localhost",
  port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  retryStrategy(times) {
    const delay = Math.min(times * 200, 5000);
    return delay;
  },
  maxRetriesPerRequest: 3,
};

// Main client for commands
const redis = new Redis(redisOptions);

// Dedicated subscriber for Pub/Sub
const redisSub = new Redis(redisOptions);

redis.on("connect", () => console.log("[Redis] Main client connected"));
redis.on("error", (err) => console.error("[Redis] Main client error:", err.message));

redisSub.on("connect", () => console.log("[Redis] Subscriber client connected"));
redisSub.on("error", (err) => console.error("[Redis] Subscriber error:", err.message));

// Graceful shutdown
function shutdownRedis() {
  redis.disconnect();
  redisSub.disconnect();
}

module.exports = { redis, redisSub, shutdownRedis };
