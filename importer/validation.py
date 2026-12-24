"""Row validation and in-file deduplication for the daily prices CSV."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Iterable, Mapping


REQUIRED_COLUMNS = (
    "date",
    "symbol",
    "name",
    "sector",
    "open",
    "high",
    "low",
    "close",
    "volume",
)


@dataclass(frozen=True)
class ValidRow:
    line_number: int
    trade_date: str
    symbol: str
    name: str
    sector: str
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: int

    @property
    def key(self) -> tuple[str, str]:
        return (self.symbol, self.trade_date)

    def fingerprint(self) -> tuple:
        return (
            self.trade_date,
            self.symbol,
            self.name,
            self.sector,
            self.open,
            self.high,
            self.low,
            self.close,
            self.volume,
        )


@dataclass(frozen=True)
class SkipEvent:
    line_number: int
    symbol: str
    trade_date: str
    reason: str


def parse_iso_date(value: str) -> str | None:
    text = (value or "").strip()
    try:
        parsed = datetime.strptime(text, "%Y-%m-%d")
    except ValueError:
        return None
    if parsed.strftime("%Y-%m-%d") != text:
        return None
    return text


def parse_positive_decimal(value: str) -> Decimal | None:
    text = (value or "").strip()
    if text == "":
        return None
    try:
        number = Decimal(text)
    except (InvalidOperation, ValueError):
        return None
    if not number.is_finite() or number <= 0:
        return None
    return number


def parse_non_negative_int(value: str) -> int | None:
    text = (value or "").strip()
    if text == "":
        return None
    if text.startswith("+"):
        text = text[1:]
    if not text.isdigit():
        return None
    return int(text)


def validate_row(raw: Mapping[str, str | None], line_number: int) -> ValidRow | SkipEvent:
    date_raw = (raw.get("date") or "").strip()
    symbol = (raw.get("symbol") or "").strip()
    name = (raw.get("name") or "").strip()
    sector = (raw.get("sector") or "").strip()

    def skip(reason: str) -> SkipEvent:
        return SkipEvent(
            line_number=line_number,
            symbol=symbol or "<empty>",
            trade_date=date_raw or "<empty>",
            reason=reason,
        )

    missing = [col for col in REQUIRED_COLUMNS if col not in raw]
    if missing:
        return skip(f"missing columns: {', '.join(missing)}")

    trade_date = parse_iso_date(date_raw)
    if trade_date is None:
        return skip(f"invalid calendar date {date_raw!r}; expected YYYY-MM-DD")

    if not symbol:
        return skip("empty symbol")
    if not name:
        return skip("empty name")
    if not sector:
        return skip("empty sector")

    prices: dict[str, Decimal] = {}
    for field in ("open", "high", "low", "close"):
        parsed = parse_positive_decimal(raw.get(field) or "")
        if parsed is None:
            return skip(f"{field} must be a number > 0 (got {raw.get(field)!r})")
        prices[field] = parsed

    open_, high, low, close = prices["open"], prices["high"], prices["low"], prices["close"]
    if high < low:
        return skip(f"OHLC inconsistent: high {high} < low {low}")
    if high < max(open_, close):
        return skip(f"OHLC inconsistent: high {high} < max(open, close) {max(open_, close)}")
    if low > min(open_, close):
        return skip(f"OHLC inconsistent: low {low} > min(open, close) {min(open_, close)}")

    volume = parse_non_negative_int(raw.get("volume") or "")
    if volume is None:
        return skip(f"volume must be a non-negative integer (got {raw.get('volume')!r})")

    return ValidRow(
        line_number=line_number,
        trade_date=trade_date,
        symbol=symbol,
        name=name,
        sector=sector,
        open=open_,
        high=high,
        low=low,
        close=close,
        volume=volume,
    )


def deduplicate(rows: Iterable[ValidRow]) -> tuple[list[ValidRow], list[SkipEvent]]:
    """Keep the first valid row for each (symbol, date); skip later repeats."""
    kept: dict[tuple[str, str], ValidRow] = {}
    skipped: list[SkipEvent] = []
    ordered: list[ValidRow] = []

    for row in rows:
        existing = kept.get(row.key)
        if existing is None:
            kept[row.key] = row
            ordered.append(row)
            continue
        if existing.fingerprint() == row.fingerprint():
            skipped.append(
                SkipEvent(
                    line_number=row.line_number,
                    symbol=row.symbol,
                    trade_date=row.trade_date,
                    reason=(
                        f"exact duplicate of line {existing.line_number} "
                        f"for ({row.symbol}, {row.trade_date})"
                    ),
                )
            )
        else:
            skipped.append(
                SkipEvent(
                    line_number=row.line_number,
                    symbol=row.symbol,
                    trade_date=row.trade_date,
                    reason=(
                        f"conflicting duplicate of line {existing.line_number} "
                        f"for ({row.symbol}, {row.trade_date}); keeping the first valid row"
                    ),
                )
            )
    return ordered, skipped
