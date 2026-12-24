-- Mini Morning Brief initial schema
-- instruments: listed stocks
-- daily_prices: OHLCV bars, unique per symbol + trade date
-- watchlist: symbols the user is tracking

CREATE TABLE IF NOT EXISTS instruments (
  symbol TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sector TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_prices (
  symbol TEXT NOT NULL REFERENCES instruments (symbol),
  trade_date DATE NOT NULL,
  open NUMERIC(12, 2) NOT NULL,
  high NUMERIC(12, 2) NOT NULL,
  low NUMERIC(12, 2) NOT NULL,
  close NUMERIC(12, 2) NOT NULL,
  volume BIGINT NOT NULL,
  CONSTRAINT daily_prices_symbol_trade_date_key UNIQUE (symbol, trade_date),
  CONSTRAINT daily_prices_ohlc_positive CHECK (
    open > 0 AND high > 0 AND low > 0 AND close > 0
  ),
  CONSTRAINT daily_prices_ohlc_consistent CHECK (
    high >= low
    AND high >= open
    AND high >= close
    AND low <= open
    AND low <= close
  ),
  CONSTRAINT daily_prices_volume_non_negative CHECK (volume >= 0)
);

CREATE INDEX IF NOT EXISTS daily_prices_symbol_trade_date_desc_idx
  ON daily_prices (symbol, trade_date DESC);

CREATE TABLE IF NOT EXISTS watchlist (
  symbol TEXT PRIMARY KEY REFERENCES instruments (symbol),
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
