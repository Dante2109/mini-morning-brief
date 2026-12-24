#!/usr/bin/env python3
"""Idempotent CSV importer for Mini Morning Brief."""

from __future__ import annotations

import argparse
import csv
import os
import sys
from pathlib import Path

import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parent))

from validation import SkipEvent, ValidRow, deduplicate, validate_row

DEFAULT_WATCHLIST = (
    "ALPHAENG",
    "BHARATCHEM",
    "CORALBANK",
    "DELTAPOWER",
    "EVERGREENFMCG",
    "HORIZONAUTO",
)

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CSV = REPO_ROOT / "data" / "sample_data.csv"


def log_skip(event: SkipEvent) -> None:
    print(
        f"SKIP line {event.line_number}: symbol={event.symbol} date={event.trade_date} "
        f"reason={event.reason}"
    )


def load_csv(path: Path) -> tuple[list[ValidRow], list[SkipEvent], int]:
    valid_rows: list[ValidRow] = []
    skipped: list[SkipEvent] = []
    total = 0

    with path.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None:
            raise SystemExit(f"{path} has no header row")
        for line_number, raw in enumerate(reader, start=2):
            total += 1
            result = validate_row(raw, line_number)
            if isinstance(result, SkipEvent):
                skipped.append(result)
                log_skip(result)
            else:
                valid_rows.append(result)

    kept, dup_skips = deduplicate(valid_rows)
    for event in dup_skips:
        log_skip(event)
        skipped.append(event)
    return kept, skipped, total


def upsert_rows(conn: psycopg.Connection, rows: list[ValidRow]) -> None:
    instruments = {}
    for row in rows:
        instruments[row.symbol] = (row.symbol, row.name, row.sector)

    with conn.cursor() as cur:
        cur.executemany(
            """
            INSERT INTO instruments (symbol, name, sector)
            VALUES (%s, %s, %s)
            ON CONFLICT (symbol) DO UPDATE
              SET name = EXCLUDED.name,
                  sector = EXCLUDED.sector
            """,
            list(instruments.values()),
        )
        cur.executemany(
            """
            INSERT INTO daily_prices (
              symbol, trade_date, open, high, low, close, volume
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (symbol, trade_date) DO UPDATE
              SET open = EXCLUDED.open,
                  high = EXCLUDED.high,
                  low = EXCLUDED.low,
                  close = EXCLUDED.close,
                  volume = EXCLUDED.volume
            """,
            [
                (
                    row.symbol,
                    row.trade_date,
                    row.open,
                    row.high,
                    row.low,
                    row.close,
                    row.volume,
                )
                for row in rows
            ],
        )


def seed_watchlist(conn: psycopg.Connection) -> None:
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM watchlist")
        count = cur.fetchone()[0]
        if count:
            print(f"Watchlist already has {count} row(s); --seed-watchlist skipped.")
            return

        cur.execute("SELECT symbol FROM instruments")
        known = {row[0] for row in cur.fetchall()}
        to_add = [symbol for symbol in DEFAULT_WATCHLIST if symbol in known]
        missing = [symbol for symbol in DEFAULT_WATCHLIST if symbol not in known]
        if missing:
            print(f"Seed watchlist skipped unknown symbols: {', '.join(missing)}")
        if not to_add:
            print("No default watchlist symbols were found in instruments.")
            return
        cur.executemany(
            """
            INSERT INTO watchlist (symbol)
            VALUES (%s)
            ON CONFLICT (symbol) DO NOTHING
            """,
            [(symbol,) for symbol in to_add],
        )
        print(f"Seeded watchlist with {len(to_add)} symbol(s): {', '.join(to_add)}")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Import daily prices CSV into PostgreSQL")
    parser.add_argument(
        "--csv",
        type=Path,
        default=Path(os.environ.get("CSV_PATH", DEFAULT_CSV)),
        help="Path to the prices CSV (default: data/sample_data.csv)",
    )
    parser.add_argument(
        "--database-url",
        default=os.environ.get("DATABASE_URL"),
        help="PostgreSQL connection URL (default: DATABASE_URL)",
    )
    parser.add_argument(
        "--seed-watchlist",
        action="store_true",
        help="Insert the default watchlist only when the watchlist table is empty",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not args.database_url:
        print("DATABASE_URL is required", file=sys.stderr)
        return 1
    if not args.csv.exists():
        print(f"CSV not found: {args.csv}", file=sys.stderr)
        return 1

    rows, skipped, total = load_csv(args.csv)
    print(
        f"Read {total} data row(s); keeping {len(rows)} valid unique row(s); "
        f"skipped {len(skipped)}."
    )

    with psycopg.connect(args.database_url) as conn:
        upsert_rows(conn, rows)
        if args.seed_watchlist:
            seed_watchlist(conn)
        conn.commit()

        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM instruments")
            n_instruments = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM daily_prices")
            n_prices = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM watchlist")
            n_watch = cur.fetchone()[0]
    print(
        f"Import complete. instruments={n_instruments} daily_prices={n_prices} "
        f"watchlist={n_watch}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
