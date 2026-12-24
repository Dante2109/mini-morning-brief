from decimal import Decimal

from validation import SkipEvent, ValidRow, deduplicate, parse_iso_date, validate_row


def base_row(**overrides):
    row = {
        "date": "2026-12-17",
        "symbol": "ALPHAENG",
        "name": "Alpha Engineering Ltd",
        "sector": "Capital Goods",
        "open": "1365",
        "high": "1416.18",
        "low": "1363.09",
        "close": "1412.71",
        "volume": "468000",
    }
    row.update(overrides)
    return row


def test_valid_row_parses():
    result = validate_row(base_row(), 2)
    assert isinstance(result, ValidRow)
    assert result.symbol == "ALPHAENG"
    assert result.close == Decimal("1412.71")
    assert result.volume == 468000


def test_invalid_month_is_rejected():
    assert parse_iso_date("2026-13-01") is None
    result = validate_row(base_row(date="2026-13-01"), 322)
    assert isinstance(result, SkipEvent)
    assert "invalid calendar date" in result.reason


def test_impossible_day_is_rejected():
    result = validate_row(base_row(date="2026-02-30"), 10)
    assert isinstance(result, SkipEvent)


def test_non_iso_date_is_rejected():
    result = validate_row(base_row(date="17-12-2026"), 10)
    assert isinstance(result, SkipEvent)


def test_empty_symbol_name_sector_rejected():
    for field in ("symbol", "name", "sector"):
        result = validate_row(base_row(**{field: "  "}), 3)
        assert isinstance(result, SkipEvent)
        assert f"empty {field}" in result.reason


def test_non_positive_prices_rejected():
    result = validate_row(base_row(close="-5"), 395)
    assert isinstance(result, SkipEvent)
    assert "close must be a number > 0" in result.reason

    result = validate_row(base_row(open="0"), 4)
    assert isinstance(result, SkipEvent)


def test_ohlc_consistency_rules():
    high_below_low = validate_row(base_row(high="10", low="12", open="11", close="11"), 5)
    assert isinstance(high_below_low, SkipEvent)
    assert "high" in high_below_low.reason

    high_below_close = validate_row(
        base_row(open="10", high="10.5", low="9", close="11"), 6
    )
    assert isinstance(high_below_close, SkipEvent)

    low_above_open = validate_row(
        base_row(open="10", high="12", low="10.5", close="11"), 7
    )
    assert isinstance(low_above_open, SkipEvent)


def test_volume_must_be_non_negative_integer():
    empty = validate_row(base_row(volume=""), 145)
    assert isinstance(empty, SkipEvent)
    assert "volume" in empty.reason

    negative = validate_row(base_row(volume="-1"), 8)
    assert isinstance(negative, SkipEvent)

    fractional = validate_row(base_row(volume="10.5"), 9)
    assert isinstance(fractional, SkipEvent)

    zero = validate_row(base_row(volume="0"), 11)
    assert isinstance(zero, ValidRow)
    assert zero.volume == 0


def test_exact_duplicate_is_skipped_and_logged():
    first = validate_row(base_row(), 7)
    second = validate_row(base_row(), 153)
    assert isinstance(first, ValidRow) and isinstance(second, ValidRow)
    kept, skipped = deduplicate([first, second])
    assert len(kept) == 1
    assert kept[0].line_number == 7
    assert len(skipped) == 1
    assert skipped[0].line_number == 153
    assert "exact duplicate of line 7" in skipped[0].reason


def test_invalid_row_does_not_block_later_valid_duplicate_key():
    invalid = validate_row(base_row(date="2026-12-11", symbol="BHARATCHEM", volume=""), 145)
    valid = validate_row(
        base_row(
            date="2026-12-11",
            symbol="BHARATCHEM",
            name="Bharat Chemicals Ltd",
            sector="Chemicals",
            open="687.09",
            high="687.69",
            low="683.82",
            close="684.39",
            volume="447803",
        ),
        176,
    )
    assert isinstance(invalid, SkipEvent)
    assert isinstance(valid, ValidRow)
    kept, skipped = deduplicate([valid])
    assert kept == [valid]
    assert skipped == []


def test_conflicting_duplicate_keeps_first_valid_row():
    first = validate_row(base_row(close="1412.71"), 7)
    second = validate_row(base_row(close="1400.00", high="1416.18"), 20)
    kept, skipped = deduplicate([first, second])
    assert len(kept) == 1
    assert kept[0].close == Decimal("1412.71")
    assert "conflicting duplicate" in skipped[0].reason
