#!/usr/bin/env python3
"""Apply versioned SQL migrations in db/migrations/."""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path

import psycopg

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"


def database_url() -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("DATABASE_URL is required to run migrations")
    return url


def applied_versions(conn: psycopg.Connection) -> set[str]:
    with conn.cursor() as cur:
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
              version TEXT PRIMARY KEY,
              applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
        cur.execute("SELECT version FROM schema_migrations")
        return {row[0] for row in cur.fetchall()}


def connect_with_retry(conninfo: str, attempts: int = 30) -> psycopg.Connection:
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            return psycopg.connect(conninfo, connect_timeout=5)
        except Exception as exc:  # pragma: no cover - startup race with Postgres
            last_error = exc
            print(f"Database not ready (attempt {attempt}/{attempts}): {exc}")
            time.sleep(1)
    assert last_error is not None
    raise last_error


def migrate(url: str | None = None) -> list[str]:
    conninfo = url or database_url()
    applied_now: list[str] = []
    files = sorted(MIGRATIONS_DIR.glob("*.sql"))
    if not files:
        raise SystemExit(f"No migration files found in {MIGRATIONS_DIR}")

    with connect_with_retry(conninfo) as conn:
        done = applied_versions(conn)
        for path in files:
            version = path.name
            if version in done:
                print(f"skip  {version} (already applied)")
                continue
            sql = path.read_text(encoding="utf-8")
            print(f"apply {version}")
            with conn.cursor() as cur:
                cur.execute(sql)
                cur.execute(
                    "INSERT INTO schema_migrations (version) VALUES (%s)",
                    (version,),
                )
            conn.commit()
            applied_now.append(version)
    return applied_now


def main() -> None:
    applied = migrate()
    if applied:
        print(f"Applied {len(applied)} migration(s).")
    else:
        print("Database is already up to date.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # pragma: no cover - CLI surface
        print(f"Migration failed: {exc}", file=sys.stderr)
        raise
