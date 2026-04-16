/**
 * Product Controller
 *
 * Handles product listing and detail retrieval from Redis.
 * Products are stored as Redis Hashes: product:{id} → {name, price, stock, image, description}
 *
 * We use SCAN instead of KEYS for production safety (non-blocking iteration).
 * For each product key, we pipeline HGETALL calls to minimize round-trips.
 */

const { redis } = require("../config/redis");
const logger = require("../config/logger");

/**
 * GET /api/products — List all products
 */
async function listProducts(req, res) {
  try {
    // Collect all product keys using SCAN (safe for production)
    const keys = [];
    let cursor = "0";
    do {
      const [nextCursor, batch] = await redis.scan(cursor, "MATCH", "product:*", "COUNT", 100);
      cursor = nextCursor;
      keys.push(...batch);
    } while (cursor !== "0");

    if (keys.length === 0) {
      return res.json({ products: [] });
    }

    // Pipeline HGETALL for each product to minimize round-trips
    const pipeline = redis.pipeline();
    keys.forEach((key) => pipeline.hgetall(key));
    const results = await pipeline.exec();

    const products = results.map(([err, data], i) => {
      if (err) {
        logger.error(`Error fetching ${keys[i]}: ${err.message}`);
        return null;
      }
      const id = keys[i].replace("product:", "");
      return {
        id,
        name: data.name || "",
        price: parseFloat(data.price) || 0,
        stock: parseInt(data.stock, 10) || 0,
        image: data.image || "",
        description: data.description || "",
      };
    }).filter(Boolean);

    res.json({ products });
  } catch (err) {
    logger.error(`listProducts error: ${err.message}`);
    res.status(500).json({ error: "Failed to fetch products" });
  }
}

/**
 * GET /api/products/:id — Get single product
 */
async function getProduct(req, res) {
  try {
    const { id } = req.params;
    const data = await redis.hgetall(`product:${id}`);

    if (!data || Object.keys(data).length === 0) {
      return res.status(404).json({ error: "Product not found" });
    }

    res.json({
      product: {
        id,
        name: data.name,
        price: parseFloat(data.price),
        stock: parseInt(data.stock, 10),
        image: data.image,
        description: data.description,
      },
    });
  } catch (err) {
    logger.error(`getProduct error: ${err.message}`);
    res.status(500).json({ error: "Failed to fetch product" });
  }
}

module.exports = { listProducts, getProduct };
