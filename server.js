/**
 * Server Entry Point
 *
 * Sets up Express with middleware, API routes, static file serving,
 * and a WebSocket server that subscribes to Redis Pub/Sub for
 * real-time cart update notifications.
 */

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const http = require("http");
const { WebSocketServer } = require("ws");
const path = require("path");

const { redis, redisSub, shutdownRedis } = require("./src/config/redis");
const logger = require("./src/config/logger");
const sessionMiddleware = require("./src/middleware/session");
const cartRoutes = require("./src/routes/cart");
const productRoutes = require("./src/routes/products");

const app = express();
const PORT = process.env.PORT || 3000;

// ──── Middleware ────
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Request logging
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.url}`);
  next();
});

// Session middleware (creates/refreshes Redis-backed sessions)
app.use(sessionMiddleware);

// ──── Static Files (Frontend) ────
app.use(express.static(path.join(__dirname, "public")));

// ──── API Routes ────
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);

// Checkout is at /api/checkout (separate mount)
const { checkout } = require("./src/controllers/cartController");
app.post("/api/checkout", checkout);

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", redis: redis.status, uptime: process.uptime() });
});

// ──── Error Handler ────
app.use((err, req, res, next) => {
  logger.error(`Unhandled error: ${err.message}`);
  res.status(500).json({ error: "Internal server error" });
});

// ──── HTTP Server + WebSocket ────
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

// Track WebSocket clients by userId
const wsClients = new Map(); // userId → Set<ws>

wss.on("connection", (ws, req) => {
  // Parse session cookie from upgrade request to identify user
  let userId = "anonymous";

  const cookieHeader = req.headers.cookie || "";
  const sessionMatch = cookieHeader.match(/session_id=([^;]+)/);
  if (sessionMatch) {
    const sessionId = sessionMatch[1];
    // Look up userId from Redis
    redis.hget(`session:${sessionId}`, "user_id").then((uid) => {
      if (uid) {
        userId = uid;
        if (!wsClients.has(userId)) wsClients.set(userId, new Set());
        wsClients.get(userId).add(ws);
        logger.info(`[WS] Client connected: ${userId}`);

        // Subscribe to this user's cart update channel
        redisSub.subscribe(`cart:updates:${userId}`).catch(() => {});
      }
    });
  }

  ws.on("close", () => {
    if (wsClients.has(userId)) {
      wsClients.get(userId).delete(ws);
      if (wsClients.get(userId).size === 0) {
        wsClients.delete(userId);
        redisSub.unsubscribe(`cart:updates:${userId}`).catch(() => {});
      }
    }
    logger.info(`[WS] Client disconnected: ${userId}`);
  });

  ws.on("error", (err) => {
    logger.error(`[WS] Error: ${err.message}`);
  });
});

// Forward Redis Pub/Sub messages to the right WebSocket clients
redisSub.on("message", (channel, message) => {
  // channel = "cart:updates:{userId}"
  const userId = channel.replace("cart:updates:", "");
  const clients = wsClients.get(userId);
  if (clients) {
    clients.forEach((ws) => {
      if (ws.readyState === 1) {
        ws.send(message);
      }
    });
  }
});

// ──── Start Server ────
server.listen(PORT, () => {
  logger.info(`🚀 Shopping Cart server running on http://localhost:${PORT}`);
  logger.info(`📡 WebSocket available at ws://localhost:${PORT}/ws`);
});

// ──── Graceful Shutdown ────
process.on("SIGTERM", () => {
  logger.info("SIGTERM received — shutting down gracefully");
  server.close();
  shutdownRedis();
  process.exit(0);
});

process.on("SIGINT", () => {
  logger.info("SIGINT received — shutting down gracefully");
  server.close();
  shutdownRedis();
  process.exit(0);
});
