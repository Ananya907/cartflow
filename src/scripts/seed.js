/**
 * Seed Script — Populate Redis with sample product data
 *
 * Each product is stored as a Redis Hash:
 *   Key:    product:{id}
 *   Fields: name, price, stock, image, description
 *
 * This script is idempotent — it overwrites existing product keys.
 * Run with: npm run seed
 */

require("dotenv").config();
const Redis = require("ioredis");

const redis = new Redis({
  host: process.env.REDIS_HOST || "localhost",
  port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
});

const products = [
  {
    id: "p001",
    name: "Wireless Noise-Cancelling Headphones",
    price: "149.99",
    stock: "25",
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400&q=80",
    description: "Premium over-ear headphones with active noise cancellation and 30-hour battery life.",
  },
  {
    id: "p002",
    name: "Mechanical Gaming Keyboard",
    price: "89.99",
    stock: "40",
    image: "https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?w=400&q=80",
    description: "RGB backlit mechanical keyboard with Cherry MX switches and programmable macros.",
  },
  {
    id: "p003",
    name: "Ultra-Wide Curved Monitor",
    price: "599.99",
    stock: "10",
    image: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=400&q=80",
    description: '34" UWQHD curved monitor with 144Hz refresh rate and HDR support.',
  },
  {
    id: "p004",
    name: "Ergonomic Wireless Mouse",
    price: "49.99",
    stock: "60",
    image: "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=400&q=80",
    description: "Vertical ergonomic mouse with adjustable DPI and silent click technology.",
  },
  {
    id: "p005",
    name: "USB-C Docking Station",
    price: "129.99",
    stock: "30",
    image: "https://images.unsplash.com/photo-1625842268584-8f3296236761?w=400&q=80",
    description: "12-in-1 USB-C hub with dual HDMI, Ethernet, and 100W power delivery.",
  },
  {
    id: "p006",
    name: "Portable Bluetooth Speaker",
    price: "79.99",
    stock: "45",
    image: "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400&q=80",
    description: "Waterproof portable speaker with 360° sound and 20-hour playtime.",
  },
  {
    id: "p007",
    name: "4K Webcam with Ring Light",
    price: "119.99",
    stock: "20",
    image: "https://images.unsplash.com/photo-1587826080692-f439cd0b70e0?w=400&q=80",
    description: "Ultra HD webcam with built-in ring light, auto-focus, and noise-reducing microphone.",
  },
  {
    id: "p008",
    name: "Smart LED Desk Lamp",
    price: "59.99",
    stock: "35",
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=400&q=80",
    description: "Touch-controlled LED desk lamp with adjustable color temperature and USB charging port.",
  },
];

async function seed() {
  console.log("🌱 Seeding product data into Redis...\n");

  const pipeline = redis.pipeline();

  for (const product of products) {
    const key = `product:${product.id}`;
    pipeline.hset(key, {
      name: product.name,
      price: product.price,
      stock: product.stock,
      image: product.image,
      description: product.description,
    });
    console.log(`  ✓ ${product.id}: ${product.name} ($${product.price}, stock: ${product.stock})`);
  }

  await pipeline.exec();
  console.log(`\n✅ Seeded ${products.length} products successfully.`);

  redis.disconnect();
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err.message);
  redis.disconnect();
  process.exit(1);
});
