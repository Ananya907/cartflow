# CartFlow — Redis Shopping Cart Management System

A full-stack, high-performance shopping cart system demonstrating efficient use of Redis data structures, atomic transactions (Lua scripts), session management, and real-time updates via WebSocket + Pub/Sub.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js + Express |
| Database | Redis (via ioredis) |
| Frontend | Vanilla HTML / CSS / JavaScript |
| Real-time | WebSocket + Redis Pub/Sub |
| Containerization | Docker Compose (optional) |

## Project Structure

```
ShoppingCartRedis/
├── server.js                    # Express + WebSocket entry point
├── package.json
├── .env                         # Environment variables
├── docker-compose.yml           # Redis + App containers
├── Dockerfile
├── src/
│   ├── config/
│   │   ├── redis.js             # ioredis client setup (main + pub/sub)
│   │   └── logger.js            # Winston logger
│   ├── middleware/
│   │   └── session.js           # Redis-backed session with TTL
│   ├── controllers/
│   │   ├── cartController.js    # Cart CRUD with Lua scripts
│   │   └── productController.js # Product listing with SCAN + pipeline
│   ├── routes/
│   │   ├── cart.js              # Cart API endpoints
│   │   └── products.js          # Product API endpoints
│   ├── lua/
│   │   ├── addToCart.lua         # Atomic: check stock → add to cart
│   │   ├── removeFromCart.lua    # Atomic: remove from cart → restore stock
│   │   ├── clearCart.lua         # Atomic: clear cart → restore all stock
│   │   └── checkout.lua         # Atomic: validate → clear cart
│   └── scripts/
│       └── seed.js              # Seed 8 sample products
├── public/
│   ├── index.html               # Single-page UI
│   ├── css/style.css            # Premium dark theme + glassmorphism
│   └── js/app.js                # Frontend logic + WebSocket client
└── logs/                        # Winston log output
```

## Prerequisites

- **Node.js** v18+ installed
- **Redis** server running on `localhost:6379`

### Installing Redis on Windows

**Option A — Docker (recommended if Docker Desktop is installed):**
```bash
docker compose up -d redis
```

**Option B — WSL (Windows Subsystem for Linux):**
```bash
# In WSL terminal:
sudo apt update && sudo apt install redis-server
sudo service redis-server start
```

**Option C — Memurai (native Windows Redis alternative):**
Download from https://www.memurai.com/get-memurai — it's a Redis-compatible Windows service.

**Option D — Redis Windows builds:**
Download from https://github.com/microsoftarchive/redis/releases

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Start Redis (choose one method above)

### 3. Seed sample products
```bash
npm run seed
```

### 4. Start the server
```bash
npm start
```

### 5. Open in browser
```
http://localhost:3000
```

## API Endpoints

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| `GET` | `/api/products` | — | List all products |
| `GET` | `/api/products/:id` | — | Get single product |
| `POST` | `/api/cart/add` | `{ product_id, quantity }` | Add item to cart |
| `PUT` | `/api/cart/update` | `{ product_id, quantity }` | Update quantity |
| `DELETE` | `/api/cart/remove` | `{ product_id }` | Remove item |
| `GET` | `/api/cart/view` | — | View cart + totals |
| `DELETE` | `/api/cart/clear` | — | Clear entire cart |
| `POST` | `/api/checkout` | — | Checkout simulation |
| `GET` | `/api/health` | — | Health check |

## API Examples (curl)

```bash
# Add item to cart
curl -X POST http://localhost:3000/api/cart/add \
  -H "Content-Type: application/json" \
  -d '{"product_id":"p001","quantity":2}' \
  -b cookies.txt -c cookies.txt

# View cart
curl http://localhost:3000/api/cart/view \
  -b cookies.txt -c cookies.txt

# Update quantity
curl -X PUT http://localhost:3000/api/cart/update \
  -H "Content-Type: application/json" \
  -d '{"product_id":"p001","quantity":5}' \
  -b cookies.txt -c cookies.txt

# Remove item
curl -X DELETE http://localhost:3000/api/cart/remove \
  -H "Content-Type: application/json" \
  -d '{"product_id":"p001"}' \
  -b cookies.txt -c cookies.txt

# Clear cart
curl -X DELETE http://localhost:3000/api/cart/clear \
  -b cookies.txt -c cookies.txt

# Checkout
curl -X POST http://localhost:3000/api/checkout \
  -b cookies.txt -c cookies.txt
```

## Redis Data Structures

| Key Pattern | Type | Purpose |
|-------------|------|---------|
| `product:{id}` | Hash | Product catalog (name, price, stock, image, description) |
| `cart:{user_id}` | Hash | Cart items (field=product_id, value=quantity) |
| `session:{session_id}` | Hash + TTL | User sessions (user_id, created_at) — expires after 30 min |

## Key Design Decisions

### Lua Scripts for Atomicity
All cart mutations use Lua scripts executed atomically inside Redis. This prevents race conditions — for example, two users can't both buy the last item in stock because the stock check and decrement happen in a single atomic operation.

### MULTI/EXEC for Compound Operations
Simple compound operations like "update cart quantity + reset TTL" use Redis MULTI/EXEC transactions — faster than Lua for cases that don't need conditional logic.

### Session Management
Sessions are stored as Redis Hashes with a 30-minute TTL that refreshes on every request. Cart data uses a separate 7-day TTL, so cart contents persist even if the session cookie expires.

### Real-time Updates
The server publishes cart events via Redis Pub/Sub. A dedicated subscriber client forwards these events to connected WebSocket clients, enabling real-time cart badge updates across browser tabs.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `REDIS_HOST` | `localhost` | Redis host |
| `REDIS_PORT` | `6379` | Redis port |
| `REDIS_PASSWORD` | (empty) | Redis password |
| `SESSION_TTL` | `1800` | Session TTL in seconds (30 min) |
| `CART_TTL` | `604800` | Cart TTL in seconds (7 days) |
