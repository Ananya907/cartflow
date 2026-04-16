-- ============================================================
-- Shopping Cart MySQL Initialization Script
-- Creates the database schema and seeds sample product data.
-- This runs automatically when the MySQL container starts
-- for the first time.
-- ============================================================

-- Use the shopping_cart database (created by MYSQL_DATABASE env var)
USE shopping_cart;

-- ─── Products Table ───
CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(10) PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    stock INT NOT NULL DEFAULT 0,
    image VARCHAR(500) DEFAULT '',
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Sessions Table ───
CREATE TABLE IF NOT EXISTS sessions (
    session_id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Cart Items Table ───
CREATE TABLE IF NOT EXISTS cart_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    product_id VARCHAR(10) NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE KEY unique_user_product (user_id, product_id),
    INDEX idx_cart_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Seed Products ───
INSERT IGNORE INTO products (id, name, price, stock, image, description) VALUES
    ('p001', 'Wireless Noise-Cancelling Headphones', 149.99, 25,
     'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400&q=80',
     'Premium over-ear headphones with active noise cancellation and 30-hour battery life.'),
    ('p002', 'Mechanical Gaming Keyboard', 89.99, 40,
     'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?w=400&q=80',
     'RGB backlit mechanical keyboard with Cherry MX switches and programmable macros.'),
    ('p003', 'Ultra-Wide Curved Monitor', 599.99, 10,
     'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=400&q=80',
     '34" UWQHD curved monitor with 144Hz refresh rate and HDR support.'),
    ('p004', 'Ergonomic Wireless Mouse', 49.99, 60,
     'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=400&q=80',
     'Vertical ergonomic mouse with adjustable DPI and silent click technology.'),
    ('p005', 'USB-C Docking Station', 129.99, 30,
     'https://images.unsplash.com/photo-1625842268584-8f3296236761?w=400&q=80',
     '12-in-1 USB-C hub with dual HDMI, Ethernet, and 100W power delivery.'),
    ('p006', 'Portable Bluetooth Speaker', 79.99, 45,
     'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400&q=80',
     'Waterproof portable speaker with 360° sound and 20-hour playtime.'),
    ('p007', '4K Webcam with Ring Light', 119.99, 20,
     'https://images.unsplash.com/photo-1587826080692-f439cd0b70e0?w=400&q=80',
     'Ultra HD webcam with built-in ring light, auto-focus, and noise-reducing microphone.'),
    ('p008', 'Smart LED Desk Lamp', 59.99, 35,
     'https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=400&q=80',
     'Touch-controlled LED desk lamp with adjustable color temperature and USB charging port.');
