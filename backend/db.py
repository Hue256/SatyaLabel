from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Generator

DB_PATH = Path(__file__).resolve().parent / "data" / "satyalabel.db"


@contextmanager
def get_connection() -> Generator[sqlite3.Connection, None, None]:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH, timeout=30)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def init_db() -> None:
    with get_connection() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS audit_sessions (
                id TEXT PRIMARY KEY,
                store_name TEXT,
                district TEXT,
                created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS audit_items (
                id TEXT PRIMARY KEY,
                session_id TEXT,
                barcode TEXT,
                product_name TEXT,
                brand TEXT,
                mrp REAL,
                batch_no TEXT,
                net_qty TEXT,
                exp_date TEXT,
                fssai_no TEXT,
                compliance_score INTEGER,
                risk_level TEXT,
                status TEXT,
                violation_codes TEXT,
                is_duplicate INTEGER DEFAULT 0,
                photo_path TEXT,
                created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS stores (
                id TEXT PRIMARY KEY,
                name TEXT,
                district TEXT,
                lat REAL,
                lng REAL
            );
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE,
                password_hash TEXT,
                role TEXT,
                created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                username TEXT,
                role TEXT,
                action TEXT,
                details TEXT,
                created_at TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_audit_items_session
                ON audit_items(session_id);
            """
        )
