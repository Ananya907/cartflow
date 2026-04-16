/**
 * Session Middleware
 *
 * Redis-backed session management using cookies.
 *
 * How it works:
 * 1. Check for `session_id` cookie on incoming request
 * 2. If missing → generate a new UUID, create `session:{id}` hash in Redis
 *    with a TTL (SESSION_TTL, default 30 minutes)
 * 3. If present → verify it exists in Redis. If expired/missing, create new one.
 * 4. Refresh TTL on every request to keep active sessions alive
 * 5. Attach `req.sessionId` and `req.userId` to the request
 *
 * The user_id is derived from the session_id for simplicity.
 * In production, this would come from an auth system.
 */

const { v4: uuidv4 } = require("uuid");
const { redis } = require("../config/redis");
const logger = require("../config/logger");

const SESSION_TTL = parseInt(process.env.SESSION_TTL, 10) || 1800; // 30 min

async function sessionMiddleware(req, res, next) {
  try {
    let sessionId = req.cookies?.session_id;

    if (sessionId) {
      // Verify session exists in Redis
      const exists = await redis.exists(`session:${sessionId}`);
      if (!exists) {
        // Session expired — create a new one but try to preserve user_id
        sessionId = null;
      }
    }

    if (!sessionId) {
      // Generate new session
      sessionId = uuidv4();
      const userId = `user_${sessionId.split("-")[0]}`; // Deterministic user ID from session

      // Store session in Redis Hash with TTL
      await redis
        .multi()
        .hset(`session:${sessionId}`, "user_id", userId, "created_at", Date.now().toString())
        .expire(`session:${sessionId}`, SESSION_TTL)
        .exec();

      // Set cookie (httpOnly for security)
      res.cookie("session_id", sessionId, {
        httpOnly: true,
        maxAge: SESSION_TTL * 1000,
        sameSite: "lax",
      });

      logger.info(`New session created: ${sessionId} → user: ${userId}`);
    } else {
      // Refresh TTL on existing session
      await redis.expire(`session:${sessionId}`, SESSION_TTL);
    }

    // Retrieve user_id from session hash
    const userId = await redis.hget(`session:${sessionId}`, "user_id");

    // Attach to request
    req.sessionId = sessionId;
    req.userId = userId;

    next();
  } catch (err) {
    logger.error(`Session middleware error: ${err.message}`);
    next(err);
  }
}

module.exports = sessionMiddleware;
