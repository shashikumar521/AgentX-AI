from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Tuple

from ..core.config import Settings
from ..core.errors import DatabaseConnectionError, sanitize_error_message
from ..models.execution import HAS_SQLALCHEMY, Base

SQLITE_SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_calls_json TEXT NOT NULL DEFAULT '[]',
    sources_json TEXT NOT NULL DEFAULT '[]',
    timestamp TEXT NOT NULL,
    duration_sec REAL,
    created_order INTEGER NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS executions (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    user_request TEXT NOT NULL,
    final_response TEXT,
    tools_used TEXT NOT NULL,
    tool_calls_count INTEGER NOT NULL DEFAULT 0,
    events_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL,
    error_message TEXT,
    created_at TEXT NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tool_execution_logs (
    id TEXT PRIMARY KEY,
    execution_id TEXT NOT NULL,
    step_order INTEGER NOT NULL DEFAULT 1,
    tool_name TEXT NOT NULL,
    tool_input_json TEXT NOT NULL DEFAULT '{}',
    tool_output_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (execution_id) REFERENCES executions(id) ON DELETE CASCADE
);
"""


def get_sqlite_connection(db_path: str) -> sqlite3.Connection:
    if db_path != ":memory:":
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_sqlite_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SQLITE_SCHEMA_SQL)
    cols = {row["name"] for row in conn.execute("PRAGMA table_info(executions)").fetchall()}
    if "error_message" not in cols:
        conn.execute("ALTER TABLE executions ADD COLUMN error_message TEXT")
    conn.commit()


def create_sqlalchemy_engine(settings: Settings):
    if not HAS_SQLALCHEMY:
        raise DatabaseConnectionError("SQLAlchemy is not installed in this Python runtime.")

    from sqlalchemy import create_engine, event

    url = settings.sqlalchemy_database_url
    connect_args = {}
    engine_kwargs = {"pool_pre_ping": True}

    if url.startswith("sqlite"):
        sqlite_target = settings.sqlite_path
        if sqlite_target != ":memory:":
            Path(sqlite_target).parent.mkdir(parents=True, exist_ok=True)
        connect_args["check_same_thread"] = False
    else:
        if "sslmode=" not in url:
            connect_args["sslmode"] = "require"
        engine_kwargs["pool_recycle"] = 300

    try:
        engine = create_engine(url, connect_args=connect_args, **engine_kwargs)
        if url.startswith("sqlite"):
            @event.listens_for(engine, "connect")
            def _enable_sqlite_fk(dbapi_conn, _conn_record):
                cursor = dbapi_conn.cursor()
                cursor.execute("PRAGMA foreign_keys=ON")
                cursor.close()
        return engine
    except Exception as exc:
        raise DatabaseConnectionError(
            f"Failed to configure {settings.database_provider_label} database engine: {sanitize_error_message(str(exc))}"
        ) from exc


def init_sqlalchemy_schema(engine) -> None:
    if not HAS_SQLALCHEMY or Base is None:
        raise DatabaseConnectionError("SQLAlchemy ORM metadata is unavailable.")
    try:
        Base.metadata.create_all(bind=engine)
    except Exception as exc:
        raise DatabaseConnectionError(
            f"Database schema initialization failed: {sanitize_error_message(str(exc))}"
        ) from exc


def check_database_health(repo) -> Tuple[bool, str]:
    return repo.ping()
