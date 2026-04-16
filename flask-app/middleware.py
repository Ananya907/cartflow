"""
Session Middleware

MySQL-backed session management using cookies.

How it works:
  1. Check for `session_id` cookie on incoming request
  2. If missing → generate a new UUID, create session row in MySQL
  3. If present → verify it exists and hasn't expired. If invalid, create new one.
  4. Refresh expiry on every request to keep active sessions alive
  5. Attach `user_id` to Flask's `g` object for use in route handlers
"""

import uuid
from datetime import datetime, timedelta, timezone

from flask import request, g, make_response
from models import db, Session


def register_session_middleware(app):
    """Register the before_request session handler on the Flask app."""

    session_ttl = app.config.get("SESSION_TTL", 1800)

    @app.before_request
    def session_middleware():
        # Skip for static files
        if request.path.startswith("/css/") or request.path.startswith("/js/"):
            return

        session_id = request.cookies.get("session_id")
        now = datetime.now(timezone.utc)

        if session_id:
            # Verify session exists and hasn't expired
            session = Session.query.filter_by(session_id=session_id).first()
            if session and session.expires_at > now:
                # Refresh TTL
                session.expires_at = now + timedelta(seconds=session_ttl)
                db.session.commit()
                g.session_id = session_id
                g.user_id = session.user_id
                g.set_cookie = False
                return
            elif session:
                # Expired — delete it
                db.session.delete(session)
                db.session.commit()

        # Create new session
        session_id = str(uuid.uuid4())
        user_id = f"user_{session_id.split('-')[0]}"

        new_session = Session(
            session_id=session_id,
            user_id=user_id,
            created_at=now,
            expires_at=now + timedelta(seconds=session_ttl),
        )
        db.session.add(new_session)
        db.session.commit()

        g.session_id = session_id
        g.user_id = user_id
        g.set_cookie = True

        app.logger.info(f"New session created: {session_id} → user: {user_id}")

    @app.after_request
    def set_session_cookie(response):
        if getattr(g, "set_cookie", False):
            response.set_cookie(
                "session_id",
                g.session_id,
                max_age=session_ttl,
                httponly=True,
                samesite="Lax",
            )
        return response
