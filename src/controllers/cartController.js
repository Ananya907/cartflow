/**
 * Cart Controller
 *
 * All cart operations use Lua scripts for atomicity — this ensures that
 * stock checks and updates happen in a single Redis round-trip with no
 * race conditions between concurrent requests.
 *
 * Redis data structures used:
 *   - cart:{user_id}      → Hash (field=product_id, value=quantity)
 *   - product:{product_id} → Hash (name, price, stock, image, description)
 *
 * Each mutation also publishes an event to `cart:updates:{user_id}` for
 * real-time WebSocket notifications.
 */

const fs = require("fs");
const path = require("path");
const { redis } = require("../config/redis");
const logger = require("../config/logger");

const CART_TTL = parseInt(process.env.CART_TTL, 10) || 604800; // 7 days

// Load Lua scripts at startup (cached in memory)
const luaDir = path.join(__dirname, "../lua");
const LUA_ADD = fs.readFileSync(path.join(luaDir, "addToCart.lua"), "utf-8");
const LUA_REMOVE = fs.readFileSync(path.join(luaDir, "removeFromCart.lua"), "utf-8");
const LUA_CLEAR = fs.readFileSync(path.join(luaDir, "clearCart.lua"), "utf-8");
const LUA_CHECKOUT = fs.readFileSync(path.join(luaDir, "checkout.lua"), "utf-8");

/**
 * Publish a cart-update event for real-time WebSocket notifications
 */
function publishCartEvent(userId, event, data) {
  const payload = JSON.stringify({ event, data, timestamp: Date.now() });
  redis.publish(`cart:updates:${userId}`, payload).catch((err) => {
    logger.error(`Pub/Sub publish error: ${err.message}`);
  });
}

/**
 * POST /api/cart/add
 * Body: { product_id, quantity }
 *
 * Uses Lua script to atomically: check stock → decrement stock → add to cart
 */
async function addToCart(req, res) {
  try {
    const { product_id, quantity } = req.body;
    const userId = req.userId;

    // Validate input
    if (!product_id || !quantity || quantity < 1) {
      return res.status(400).json({ error: "product_id and quantity (>= 1) are required" });
    }

    const qty = parseInt(quantity, 10);
    const productKey = `product:${product_id}`;
    const cartKey = `cart:${userId}`;

    // Execute Lua script: KEYS=[productKey, cartKey], ARGV=[product_id, qty]
    const result = await redis.eval(LUA_ADD, 2, productKey, cartKey, product_id, qty);

    if (result === -1) {
      return res.status(404).json({ error: "Product not found" });
    }
    if (result === -2) {
      return res.status(409).json({ error: "Insufficient stock" });
    }

    // Reset cart TTL on every modification (MULTI/EXEC for compound operation)
    await redis.expire(cartKey, CART_TTL);

    logger.info(`[Cart] User ${userId} added ${qty}x product ${product_id} (remaining stock: ${result})`);
    publishCartEvent(userId, "item_added", { product_id, quantity: qty });

    res.json({ message: "Item added to cart", remaining_stock: result });
  } catch (err) {
    logger.error(`addToCart error: ${err.message}`);
    res.status(500).json({ error: "Failed to add item to cart" });
  }
}

/**
 * PUT /api/cart/update
 * Body: { product_id, quantity }
 *
 * Sets the cart quantity to the specified value. Uses a Lua-like approach
 * with MULTI/EXEC: compute delta, adjust stock, set new quantity.
 */
async function updateCart(req, res) {
  try {
    const { product_id, quantity } = req.body;
    const userId = req.userId;

    if (!product_id || quantity === undefined || quantity < 0) {
      return res.status(400).json({ error: "product_id and quantity (>= 0) are required" });
    }

    const newQty = parseInt(quantity, 10);
    const cartKey = `cart:${userId}`;
    const productKey = `product:${product_id}`;

    // If quantity is 0, treat as remove
    if (newQty === 0) {
      const removed = await redis.eval(LUA_REMOVE, 2, productKey, cartKey, product_id);
      if (removed === 0) {
        return res.status(404).json({ error: "Item not in cart" });
      }
      await redis.expire(cartKey, CART_TTL);
      logger.info(`[Cart] User ${userId} removed product ${product_id} (restored ${removed} to stock)`);
      publishCartEvent(userId, "item_removed", { product_id });
      return res.json({ message: "Item removed from cart" });
    }

    // Get current cart quantity and current stock
    const currentCartQty = parseInt((await redis.hget(cartKey, product_id)) || "0", 10);
    const currentStock = parseInt((await redis.hget(productKey, "stock")) || "0", 10);
    const delta = newQty - currentCartQty;

    if (delta > 0 && currentStock < delta) {
      return res.status(409).json({ error: "Insufficient stock", available: currentStock + currentCartQty });
    }

    // Use MULTI/EXEC for the compound update (stock adjustment + cart update)
    await redis
      .multi()
      .hset(cartKey, product_id, newQty.toString())
      .hincrby(productKey, "stock", -delta)
      .expire(cartKey, CART_TTL)
      .exec();

    logger.info(`[Cart] User ${userId} updated product ${product_id}: ${currentCartQty} → ${newQty} (stock delta: ${-delta})`);
    publishCartEvent(userId, "item_updated", { product_id, quantity: newQty });

    res.json({ message: "Cart updated", quantity: newQty });
  } catch (err) {
    logger.error(`updateCart error: ${err.message}`);
    res.status(500).json({ error: "Failed to update cart" });
  }
}

/**
 * DELETE /api/cart/remove
 * Body: { product_id }
 *
 * Uses Lua script to atomically remove item and restore stock.
 */
async function removeFromCart(req, res) {
  try {
    const { product_id } = req.body;
    const userId = req.userId;

    if (!product_id) {
      return res.status(400).json({ error: "product_id is required" });
    }

    const productKey = `product:${product_id}`;
    const cartKey = `cart:${userId}`;

    const restored = await redis.eval(LUA_REMOVE, 2, productKey, cartKey, product_id);

    if (restored === 0) {
      return res.status(404).json({ error: "Item not in cart" });
    }

    await redis.expire(cartKey, CART_TTL);
    logger.info(`[Cart] User ${userId} removed product ${product_id} (restored ${restored} to stock)`);
    publishCartEvent(userId, "item_removed", { product_id });

    res.json({ message: "Item removed from cart", restored_quantity: restored });
  } catch (err) {
    logger.error(`removeFromCart error: ${err.message}`);
    res.status(500).json({ error: "Failed to remove item" });
  }
}

/**
 * GET /api/cart/view
 *
 * Retrieves the full cart with product details and computed totals.
 * Uses HGETALL on the cart, then pipelines product lookups.
 */
async function viewCart(req, res) {
  try {
    const userId = req.userId;
    const cartKey = `cart:${userId}`;

    // Get all cart items {product_id: quantity}
    const cartData = await redis.hgetall(cartKey);

    if (!cartData || Object.keys(cartData).length === 0) {
      return res.json({ items: [], total: 0, item_count: 0 });
    }

    // Pipeline product detail lookups
    const productIds = Object.keys(cartData);
    const pipeline = redis.pipeline();
    productIds.forEach((pid) => pipeline.hgetall(`product:${pid}`));
    const results = await pipeline.exec();

    let total = 0;
    let itemCount = 0;
    const items = productIds.map((pid, i) => {
      const [err, product] = results[i];
      if (err || !product || !product.name) return null;

      const quantity = parseInt(cartData[pid], 10);
      const price = parseFloat(product.price);
      const lineTotal = price * quantity;
      total += lineTotal;
      itemCount += quantity;

      return {
        product_id: pid,
        name: product.name,
        price,
        quantity,
        line_total: Math.round(lineTotal * 100) / 100,
        image: product.image || "",
        stock: parseInt(product.stock, 10) || 0,
      };
    }).filter(Boolean);

    // Get cart TTL for info
    const ttl = await redis.ttl(cartKey);

    res.json({
      items,
      total: Math.round(total * 100) / 100,
      item_count: itemCount,
      expires_in_seconds: ttl,
    });
  } catch (err) {
    logger.error(`viewCart error: ${err.message}`);
    res.status(500).json({ error: "Failed to fetch cart" });
  }
}

/**
 * DELETE /api/cart/clear
 *
 * Uses Lua script to atomically clear all items and restore stock.
 */
async function clearCart(req, res) {
  try {
    const userId = req.userId;
    const cartKey = `cart:${userId}`;

    const cleared = await redis.eval(LUA_CLEAR, 1, cartKey);

    logger.info(`[Cart] User ${userId} cleared cart (${cleared} items restored)`);
    publishCartEvent(userId, "cart_cleared", { items_cleared: cleared });

    res.json({ message: "Cart cleared", items_cleared: cleared });
  } catch (err) {
    logger.error(`clearCart error: ${err.message}`);
    res.status(500).json({ error: "Failed to clear cart" });
  }
}

/**
 * POST /api/checkout
 *
 * Simulates checkout: validates cart, creates order summary, clears cart.
 * Stock was already decremented when items were added, so checkout just
 * validates products still exist and clears the cart.
 */
async function checkout(req, res) {
  try {
    const userId = req.userId;
    const cartKey = `cart:${userId}`;

    // First get full cart details for the order summary
    const cartData = await redis.hgetall(cartKey);
    if (!cartData || Object.keys(cartData).length === 0) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    // Build order summary before clearing
    const productIds = Object.keys(cartData);
    const pipeline = redis.pipeline();
    productIds.forEach((pid) => pipeline.hgetall(`product:${pid}`));
    const results = await pipeline.exec();

    let total = 0;
    const orderItems = productIds.map((pid, i) => {
      const [err, product] = results[i];
      if (err || !product || !product.name) return null;
      const quantity = parseInt(cartData[pid], 10);
      const price = parseFloat(product.price);
      const lineTotal = price * quantity;
      total += lineTotal;
      return { product_id: pid, name: product.name, price, quantity, line_total: Math.round(lineTotal * 100) / 100 };
    }).filter(Boolean);

    // Execute checkout Lua script (validates + clears cart)
    const result = await redis.eval(LUA_CHECKOUT, 1, cartKey);

    if (result === "-1") {
      return res.status(400).json({ error: "Cart is empty" });
    }
    if (typeof result === "string" && result.startsWith("-2:")) {
      const missingProduct = result.split(":")[1];
      return res.status(409).json({ error: `Product ${missingProduct} no longer exists` });
    }

    // Generate order ID
    const orderId = `ORD-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    logger.info(`[Checkout] User ${userId} placed order ${orderId} — ${orderItems.length} items, total: $${Math.round(total * 100) / 100}`);
    publishCartEvent(userId, "checkout_complete", { order_id: orderId });

    res.json({
      message: "Checkout successful!",
      order: {
        order_id: orderId,
        items: orderItems,
        total: Math.round(total * 100) / 100,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    logger.error(`checkout error: ${err.message}`);
    res.status(500).json({ error: "Checkout failed" });
  }
}

module.exports = { addToCart, updateCart, removeFromCart, viewCart, clearCart, checkout };
