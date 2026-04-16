/**
 * Product Routes
 */

const express = require("express");
const router = express.Router();
const { listProducts, getProduct } = require("../controllers/productController");

// GET /api/products — List all products
router.get("/", listProducts);

// GET /api/products/:id — Get single product details
router.get("/:id", getProduct);

module.exports = router;
