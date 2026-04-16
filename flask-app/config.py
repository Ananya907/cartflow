"""
Application Configuration

Reads settings from environment variables with sensible defaults.
Used by Flask and SQLAlchemy to connect to MySQL.
"""

import os


class Config:
    """Flask application configuration."""

    # Flask
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-key-change-in-production")
    PORT = int(os.getenv("PORT", 5000))

    # MySQL Database
    MYSQL_HOST = os.getenv("MYSQL_HOST", "localhost")
    MYSQL_PORT = int(os.getenv("MYSQL_PORT", 3306))
    MYSQL_USER = os.getenv("MYSQL_USER", "cartuser")
    MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "cartpassword")
    MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "shopping_cart")

    SQLALCHEMY_DATABASE_URI = (
        f"mysql+pymysql://{MYSQL_USER}:{MYSQL_PASSWORD}"
        f"@{MYSQL_HOST}:{MYSQL_PORT}/{MYSQL_DATABASE}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Session & Cart TTL (seconds)
    SESSION_TTL = int(os.getenv("SESSION_TTL", 1800))      # 30 minutes
    CART_TTL = int(os.getenv("CART_TTL", 604800))           # 7 days
