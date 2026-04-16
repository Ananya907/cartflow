"""
Cart Routes

All cart operations use database transactions for atomicity —
stock checks and updates happen within a single transaction
to prevent race conditions.

POST   /api/cart/add     — Add item to cart
PUT    /api/cart/update   — Update item quantity
DELETE /api/cart/remove   — Remove item from cart
GET    /api/cart/view     — View full cart with totals
DELETE /api/cart/clear    — Clear entire cart
POST   /api/checkout      — Checkout simulation
"""

import time
import random
import string
from datetime import datetime, timezone

from flask import Blueprint, request, jsonify, g, current_app
from models import db, Product, CartItem

cart_bp = Blueprint("cart", __name__)


@cart_bp.route("/add", methods=["POST"])
def add_to_cart():
    """
    Add item to cart.
    Atomically checks stock, decrements it, and adds/updates cart entry.
    """
    try:
        data = request.get_json()
        product_id = data.get("product_id")
        quantity = data.get("quantity")
        user_id = g.user_id

        if not product_id or not quantity or int(quantity) < 1:
            return jsonify({"error": "product_id and quantity (>= 1) are required"}), 400

        qty = int(quantity)

        # Use a transaction for atomicity
        product = Product.query.with_for_update().get(product_id)
        if not product:
            return jsonify({"error": "Product not found"}), 404

        if product.stock < qty:
            return jsonify({"error": "Insufficient stock"}), 409

        # Decrement stock
        product.stock -= qty

        # Add to cart or update existing entry
        cart_item = CartItem.query.filter_by(
            user_id=user_id, product_id=product_id
        ).first()

        if cart_item:
            cart_item.quantity += qty
            cart_item.updated_at = datetime.now(timezone.utc)
        else:
            cart_item = CartItem(
                user_id=user_id,
                product_id=product_id,
                quantity=qty,
            )
            db.session.add(cart_item)

        db.session.commit()

        current_app.logger.info(
            f"[Cart] User {user_id} added {qty}x product {product_id} "
            f"(remaining stock: {product.stock})"
        )

        return jsonify({
            "message": "Item added to cart",
            "remaining_stock": product.stock,
        })

    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f"addToCart error: {e}")
        return jsonify({"error": "Failed to add item to cart"}), 500


@cart_bp.route("/update", methods=["PUT"])
def update_cart():
    """
    Update cart item quantity.
    Computes the delta and adjusts stock accordingly.
    """
    try:
        data = request.get_json()
        product_id = data.get("product_id")
        quantity = data.get("quantity")
        user_id = g.user_id

        if not product_id or quantity is None or int(quantity) < 0:
            return jsonify({"error": "product_id and quantity (>= 0) are required"}), 400

        new_qty = int(quantity)

        # If quantity is 0, treat as remove
        if new_qty == 0:
            return _remove_item(user_id, product_id)

        # Lock rows for atomic update
        cart_item = CartItem.query.filter_by(
            user_id=user_id, product_id=product_id
        ).first()

        if not cart_item:
            return jsonify({"error": "Item not in cart"}), 404

        product = Product.query.with_for_update().get(product_id)
        if not product:
            return jsonify({"error": "Product not found"}), 404

        current_qty = cart_item.quantity
        delta = new_qty - current_qty

        if delta > 0 and product.stock < delta:
            return jsonify({
                "error": "Insufficient stock",
                "available": product.stock + current_qty,
            }), 409

        # Adjust stock and cart
        product.stock -= delta
        cart_item.quantity = new_qty
        cart_item.updated_at = datetime.now(timezone.utc)

        db.session.commit()

        current_app.logger.info(
            f"[Cart] User {user_id} updated product {product_id}: "
            f"{current_qty} → {new_qty} (stock delta: {-delta})"
        )

        return jsonify({"message": "Cart updated", "quantity": new_qty})

    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f"updateCart error: {e}")
        return jsonify({"error": "Failed to update cart"}), 500


@cart_bp.route("/remove", methods=["DELETE"])
def remove_from_cart():
    """Remove an item from the cart and restore stock."""
    try:
        data = request.get_json()
        product_id = data.get("product_id")
        user_id = g.user_id

        if not product_id:
            return jsonify({"error": "product_id is required"}), 400

        return _remove_item(user_id, product_id)

    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f"removeFromCart error: {e}")
        return jsonify({"error": "Failed to remove item"}), 500


def _remove_item(user_id, product_id):
    """Internal helper to remove an item and restore stock."""
    cart_item = CartItem.query.filter_by(
        user_id=user_id, product_id=product_id
    ).first()

    if not cart_item:
        return jsonify({"error": "Item not in cart"}), 404

    restored = cart_item.quantity

    # Restore stock
    product = Product.query.with_for_update().get(product_id)
    if product:
        product.stock += restored

    db.session.delete(cart_item)
    db.session.commit()

    current_app.logger.info(
        f"[Cart] User {user_id} removed product {product_id} "
        f"(restored {restored} to stock)"
    )

    return jsonify({
        "message": "Item removed from cart",
        "restored_quantity": restored,
    })


@cart_bp.route("/view", methods=["GET"])
def view_cart():
    """View the full cart with product details and computed totals."""
    try:
        user_id = g.user_id

        cart_items = CartItem.query.filter_by(user_id=user_id).all()

        if not cart_items:
            return jsonify({"items": [], "total": 0, "item_count": 0})

        total = 0.0
        item_count = 0
        items = []

        for ci in cart_items:
            item_dict = ci.to_dict()
            total += item_dict["line_total"]
            item_count += ci.quantity
            items.append(item_dict)

        return jsonify({
            "items": items,
            "total": round(total, 2),
            "item_count": item_count,
            "expires_in_seconds": current_app.config.get("CART_TTL", 604800),
        })

    except Exception as e:
        current_app.logger.error(f"viewCart error: {e}")
        return jsonify({"error": "Failed to fetch cart"}), 500


@cart_bp.route("/clear", methods=["DELETE"])
def clear_cart():
    """Clear entire cart and restore all stock."""
    try:
        user_id = g.user_id

        cart_items = CartItem.query.filter_by(user_id=user_id).all()
        cleared = len(cart_items)

        # Restore stock for each item
        for ci in cart_items:
            product = Product.query.with_for_update().get(ci.product_id)
            if product:
                product.stock += ci.quantity
            db.session.delete(ci)

        db.session.commit()

        current_app.logger.info(
            f"[Cart] User {user_id} cleared cart ({cleared} items restored)"
        )

        return jsonify({"message": "Cart cleared", "items_cleared": cleared})

    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f"clearCart error: {e}")
        return jsonify({"error": "Failed to clear cart"}), 500


@cart_bp.route("/checkout", methods=["POST"])
def checkout():
    """
    Simulate checkout: validate cart, build order summary, clear cart.
    Stock was already decremented on add, so checkout just validates
    and clears.
    """
    try:
        user_id = g.user_id

        cart_items = CartItem.query.filter_by(user_id=user_id).all()

        if not cart_items:
            return jsonify({"error": "Cart is empty"}), 400

        # Build order summary
        total = 0.0
        order_items = []

        for ci in cart_items:
            if not ci.product:
                return jsonify({
                    "error": f"Product {ci.product_id} no longer exists"
                }), 409

            line_total = round(float(ci.product.price) * ci.quantity, 2)
            total += line_total
            order_items.append({
                "product_id": ci.product_id,
                "name": ci.product.name,
                "price": float(ci.product.price),
                "quantity": ci.quantity,
                "line_total": line_total,
            })

        # Clear cart (don't restore stock — it was already decremented)
        for ci in cart_items:
            db.session.delete(ci)

        db.session.commit()

        # Generate order ID
        rand_suffix = "".join(
            random.choices(string.ascii_uppercase + string.digits, k=6)
        )
        order_id = f"ORD-{int(time.time() * 1000)}-{rand_suffix}"

        current_app.logger.info(
            f"[Checkout] User {user_id} placed order {order_id} — "
            f"{len(order_items)} items, total: ${round(total, 2)}"
        )

        return jsonify({
            "message": "Checkout successful!",
            "order": {
                "order_id": order_id,
                "items": order_items,
                "total": round(total, 2),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        })

    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f"checkout error: {e}")
        return jsonify({"error": "Checkout failed"}), 500
