"""
Product Routes

GET /api/products      — List all products
GET /api/products/<id> — Get single product details
"""

from flask import Blueprint, jsonify
from models import Product

products_bp = Blueprint("products", __name__)


@products_bp.route("/", methods=["GET"])
def list_products():
    """List all products from the catalog."""
    try:
        all_products = Product.query.all()
        return jsonify({"products": [p.to_dict() for p in all_products]})
    except Exception as e:
        return jsonify({"error": "Failed to fetch products"}), 500


@products_bp.route("/<product_id>", methods=["GET"])
def get_product(product_id):
    """Get a single product by ID."""
    try:
        product = Product.query.get(product_id)
        if not product:
            return jsonify({"error": "Product not found"}), 404
        return jsonify({"product": product.to_dict()})
    except Exception as e:
        return jsonify({"error": "Failed to fetch product"}), 500
