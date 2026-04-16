"""
Server Entry Point

Sets up Flask with middleware, API routes, static file serving,
and database initialization. This is the equivalent of the
original server.js but using Flask + MySQL instead of Express + Redis.
"""

import os
import sys
import time
import logging

from flask import Flask, jsonify
from flask_cors import CORS

from config import Config
from models import db
from middleware import register_session_middleware
from seed import seed_products
from routes.products import products_bp
from routes.cart import cart_bp


def create_app():
    """Application factory — creates and configures the Flask app."""

    app = Flask(
        __name__,
        static_folder="../public",
        static_url_path="",
    )

    # Load configuration
    app.config.from_object(Config)

    # ─── Logging ───
    logging.basicConfig(
        level=logging.INFO,
        format="[%(asctime)s] %(levelname)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    # ─── CORS ───
    CORS(app, supports_credentials=True)

    # ─── Database ───
    db.init_app(app)

    # ─── Session Middleware ───
    register_session_middleware(app)

    # ─── API Routes ───
    app.register_blueprint(products_bp, url_prefix="/api/products")
    app.register_blueprint(cart_bp, url_prefix="/api/cart")

    # Checkout at separate mount (same as original)
    @app.route("/api/checkout", methods=["POST"])
    def checkout_route():
        from routes.cart import checkout
        return checkout()

    # Health check
    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({
            "status": "ok",
            "database": "mysql",
            "uptime": time.time() - app.config.get("START_TIME", time.time()),
        })

    # Serve index.html for root
    @app.route("/")
    def index():
        return app.send_static_file("index.html")

    # ─── Error Handler ───
    @app.errorhandler(500)
    def internal_error(error):
        app.logger.error(f"Unhandled error: {error}")
        return jsonify({"error": "Internal server error"}), 500

    @app.errorhandler(404)
    def not_found(error):
        # Try to serve as static file, otherwise 404
        return jsonify({"error": "Not found"}), 404

    return app


def wait_for_db(app, max_retries=30, delay=2):
    """Wait for MySQL to become available before starting."""
    for attempt in range(1, max_retries + 1):
        try:
            with app.app_context():
                db.engine.connect()
            app.logger.info("[MySQL] Database connection established")
            return True
        except Exception as e:
            app.logger.warning(
                f"[MySQL] Connection attempt {attempt}/{max_retries} failed: {e}"
            )
            if attempt < max_retries:
                time.sleep(delay)
    app.logger.error("[MySQL] Could not connect to database after retries")
    return False


if __name__ == "__main__":
    app = create_app()
    app.config["START_TIME"] = time.time()

    # Wait for database to be ready (important in Docker)
    if not wait_for_db(app):
        sys.exit(1)

    # Create tables and seed data
    with app.app_context():
        db.create_all()
        app.logger.info("[MySQL] Database tables created")
        seed_products()

    port = app.config.get("PORT", 5000)
    app.logger.info(f"🚀 Shopping Cart server running on http://localhost:{port}")
    app.run(host="0.0.0.0", port=port, debug=False)
