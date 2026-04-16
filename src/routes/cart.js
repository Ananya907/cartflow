/**
 * Cart Routes
 *
 * All routes require a valid session (handled by session middleware).
 */

const express = require("express");
const router = express.Router();
const {
  addToCart,
  updateCart,
  removeFromCart,
  viewCart,
  clearCart,
  checkout,
} = require("../controllers/cartController");

// POST   /api/cart/add     — Add item to cart
router.post("/add", addToCart);

// PUT    /api/cart/update   — Update item quantity
router.put("/update", updateCart);

// DELETE /api/cart/remove   — Remove item from cart
router.delete("/remove", removeFromCart);

// GET    /api/cart/view     — View full cart
router.get("/view", viewCart);

// DELETE /api/cart/clear    — Clear entire cart
router.delete("/clear", clearCart);

// POST   /api/checkout      — Checkout simulation
router.post("/", checkout); // mounted at /api/checkout

module.exports = router;
