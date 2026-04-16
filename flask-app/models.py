"""
SQLAlchemy Models

Defines the database schema for the Shopping Cart system:
  - Product: catalog items with stock tracking
  - Session: cookie-based sessions with TTL
  - CartItem: user cart entries with quantity and product FK
"""

from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


class Product(db.Model):
    """Product catalog item."""

    __tablename__ = "products"

    id = db.Column(db.String(10), primary_key=True)
    name = db.Column(db.String(200), nullable=False)
    price = db.Column(db.Numeric(10, 2), nullable=False)
    stock = db.Column(db.Integer, nullable=False, default=0)
    image = db.Column(db.String(500), default="")
    description = db.Column(db.Text, default="")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "price": float(self.price),
            "stock": self.stock,
            "image": self.image or "",
            "description": self.description or "",
        }


class Session(db.Model):
    """Server-side session stored in MySQL."""

    __tablename__ = "sessions"

    session_id = db.Column(db.String(36), primary_key=True)
    user_id = db.Column(db.String(50), nullable=False)
    created_at = db.Column(
        db.DateTime, default=lambda: datetime.now(timezone.utc)
    )
    expires_at = db.Column(db.DateTime, nullable=False)


class CartItem(db.Model):
    """Individual item in a user's cart."""

    __tablename__ = "cart_items"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(50), nullable=False, index=True)
    product_id = db.Column(
        db.String(10), db.ForeignKey("products.id"), nullable=False
    )
    quantity = db.Column(db.Integer, nullable=False, default=1)
    created_at = db.Column(
        db.DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = db.Column(
        db.DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationship for easy product lookups
    product = db.relationship("Product", backref="cart_entries", lazy="joined")

    __table_args__ = (
        db.UniqueConstraint("user_id", "product_id", name="unique_user_product"),
    )

    def to_dict(self):
        return {
            "product_id": self.product_id,
            "name": self.product.name,
            "price": float(self.product.price),
            "quantity": self.quantity,
            "line_total": round(float(self.product.price) * self.quantity, 2),
            "image": self.product.image or "",
            "stock": self.product.stock,
        }
