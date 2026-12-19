from __future__ import annotations

import json
import logging
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Iterator

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator


DATABASE_PATH = Path(__file__).resolve().parent / "data" / "satyalabel.db"
load_dotenv(DATABASE_PATH.parent.parent / ".env")
load_dotenv(DATABASE_PATH.parent / ".env")
JWT_ALGORITHM = "HS256"
JWT_SECRET = os.environ.get("JWT_SECRET")
logger = logging.getLogger(__name__)
if not JWT_SECRET:
    if os.environ.get("ENVIRONMENT", "development").lower() in {"production", "prod"}:
        raise RuntimeError("JWT_SECRET must be set outside development.")
    JWT_SECRET = "satyalabel-development-only-secret-change-before-deployment-2026"
    logger.warning("JWT_SECRET is unset; using the development-only fallback.")
elif len(JWT_SECRET.encode("utf-8")) < 32:
    raise RuntimeError("JWT_SECRET must contain at least 32 UTF-8 bytes.")

ROLE_ORDER = {"consumer": 0, "inspector": 1, "admin": 2}
DEMO_ACCOUNTS = (
    ("consumer", "consumer"),
    ("inspector", "inspector"),
    ("admin", "admin"),
)
bearer_scheme = HTTPBearer(auto_error=False)
Username = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=3,
        max_length=32,
        pattern=r"^[a-zA-Z0-9_.-]+$",
    ),
]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: Username
    password: Annotated[str, Field(min_length=8, max_length=72)]

    @field_validator("password")
    @classmethod
    def enforce_bcrypt_byte_limit(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes.")
        return value


class AuthenticatedUser(BaseModel):
    username: str
    role: str


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def _connect() -> Iterator[sqlite3.Connection]:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def _password_bytes(password: str) -> bytes:
    encoded = password.encode("utf-8")
    if len(encoded) > 72:
        raise ValueError("Password exceeds bcrypt's 72-byte limit.")
    return encoded


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_password_bytes(password), bcrypt.gensalt()).decode("ascii")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(_password_bytes(password), password_hash.encode("ascii"))
    except (ValueError, TypeError, UnicodeEncodeError):
        return False


def demo_password(username: str) -> str:
    """Return configured demo credentials without placing them in responses/logs."""
    env_name = f"DEMO_{username.upper()}_PASSWORD"
    return os.environ.get(env_name, f"{username}-demo-2026!")


def initialize_auth_database() -> None:
    """Create missing auth tables and seed only absent demo accounts."""
    with _connect() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                username TEXT PRIMARY KEY,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('consumer', 'inspector', 'admin')),
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL,
                role TEXT NOT NULL,
                action TEXT NOT NULL,
                details TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        required_audit_columns = {
            "id": "INTEGER",
            "username": "TEXT NOT NULL DEFAULT ''",
            "role": "TEXT NOT NULL DEFAULT ''",
            "action": "TEXT NOT NULL DEFAULT ''",
            "details": "TEXT NOT NULL DEFAULT '{}'",
            "created_at": "TEXT NOT NULL DEFAULT ''",
        }
        existing_audit_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(audit_logs)")
        }
        for column, declaration in required_audit_columns.items():
            if column not in existing_audit_columns:
                connection.execute(f"ALTER TABLE audit_logs ADD COLUMN {column} {declaration}")
        connection.execute("UPDATE audit_logs SET id = rowid WHERE id IS NULL")
        required_user_columns = {
            "username": "TEXT",
            "password_hash": "TEXT NOT NULL DEFAULT ''",
            "role": "TEXT NOT NULL DEFAULT 'consumer'",
            "is_active": "INTEGER NOT NULL DEFAULT 1",
            "created_at": "TEXT NOT NULL DEFAULT ''",
        }
        existing_user_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(users)")
        }
        for column, declaration in required_user_columns.items():
            if column not in existing_user_columns:
                connection.execute(f"ALTER TABLE users ADD COLUMN {column} {declaration}")
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC)"
        )
        for username, role in DEMO_ACCOUNTS:
            exists = connection.execute(
                "SELECT 1 FROM users WHERE username = ?", (username,)
            ).fetchone()
            if exists is None:
                password = demo_password(username)
                connection.execute(
                    """
                    INSERT INTO users (username, password_hash, role, is_active, created_at)
                    VALUES (?, ?, ?, 1, ?)
                    """,
                    (username, hash_password(password), role, _utc_now()),
                )


def write_audit_log(
    username: str,
    role: str,
    action: str,
    details: dict | None = None,
) -> None:
    def redact(value):
        forbidden_keys = {
            "password",
            "password_hash",
            "hash",
            "jwt_secret",
            "secret",
            "token",
            "access_token",
            "authorization",
        }
        if isinstance(value, dict):
            return {
                key: "[REDACTED]" if str(key).lower() in forbidden_keys else redact(item)
                for key, item in value.items()
            }
        if isinstance(value, (list, tuple)):
            return [redact(item) for item in value]
        if isinstance(value, str) and JWT_SECRET and value == JWT_SECRET:
            return "[REDACTED]"
        return value

    safe_details = json.dumps(redact(details or {}), ensure_ascii=False, separators=(",", ":"))
    with _connect() as connection:
        cursor = connection.execute(
            """
            INSERT INTO audit_logs (username, role, action, details, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (username, role, action, safe_details, _utc_now()),
        )
        connection.execute(
            "UPDATE audit_logs SET id = ? WHERE rowid = ? AND id IS NULL",
            (cursor.lastrowid, cursor.lastrowid),
        )


def create_access_token(username: str, role: str) -> str:
    expires_at = datetime.now(timezone.utc) + timedelta(hours=8)
    return jwt.encode(
        {"sub": username, "role": role, "exp": expires_at},
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )


def authenticate_user(username: str, password: str) -> AuthenticatedUser | None:
    with _connect() as connection:
        row = connection.execute(
            """
            SELECT username, password_hash, role, is_active
            FROM users WHERE username = ?
            """,
            (username,),
        ).fetchone()
    if row is None or not row["is_active"] or not verify_password(password, row["password_hash"]):
        return None
    return AuthenticatedUser(username=row["username"], role=row["role"])


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication is required.",
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized()
    user = user_from_token(credentials.credentials)
    if user is None:
        raise _unauthorized()
    return user


def user_from_token(token: str) -> AuthenticatedUser | None:
    try:
        payload = jwt.decode(
            token,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
    except jwt.PyJWTError:
        return None
    username = payload.get("sub")
    if not isinstance(username, str):
        return None
    with _connect() as connection:
        row = connection.execute(
            "SELECT username, role, is_active FROM users WHERE username = ?",
            (username,),
        ).fetchone()
    if row is None or not row["is_active"]:
        return None
    return AuthenticatedUser(username=row["username"], role=row["role"])


def require_role(required_role: str):
    if required_role not in ROLE_ORDER:
        raise ValueError(f"Unknown role: {required_role}")

    async def role_dependency(
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> AuthenticatedUser:
        if ROLE_ORDER[user.role] < ROLE_ORDER[required_role]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account role cannot access this endpoint.",
            )
        return user

    return role_dependency


def read_audit_logs(
    limit: int = 100,
    role: str | None = None,
    action: str | None = None,
) -> list[dict]:
    filters = []
    parameters: list[object] = []
    if role:
        filters.append("role = ?")
        parameters.append(role)
    if action:
        filters.append("action = ?")
        parameters.append(action)
    where_clause = f"WHERE {' AND '.join(filters)}" if filters else ""
    parameters.append(limit)
    with _connect() as connection:
        rows = connection.execute(
            f"""
            SELECT id, username, role, action, details, created_at
            FROM audit_logs
            {where_clause}
            ORDER BY created_at DESC, id DESC
            LIMIT ?
            """,
            parameters,
        ).fetchall()
    return [dict(row) for row in rows]


def read_dashboard_summary() -> dict:
    with _connect() as connection:
        total = connection.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
        actions = connection.execute(
            "SELECT action, COUNT(*) AS count FROM audit_logs GROUP BY action"
        ).fetchall()
    return {
        "audit_log_entries": total,
        "actions": {row["action"]: row["count"] for row in actions},
    }
