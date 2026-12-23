# Mini Morning Brief

A small full-stack morning brief for a personal stock watchlist. The app loads daily OHLCV prices into PostgreSQL, computes fact-only flags in a deterministic TypeScript engine, and serves a mobile-first Next.js UI.

The stack is:

- **PostgreSQL** for instruments, daily prices, and the watchlist
- **Python importer** for validated, idempotent CSV loads
- **NestJS API** (Node server or Vercel serverless function)
- **Next.js App Router** web app

This repository is meant to be hosted with the web app and API on Vercel and PostgreSQL on Neon. Local development can use Docker Compose or a manual setup.

## What the brief shows

For a chosen trading date (default: the latest date in `daily_prices`), each watchlisted stock gets:

- close, day change %, volume versus the previous 20 trading days, and the previous 20-day closing high/low
- flags:
  - `Large move` (Critical) when `|dayChangePct| >= 5`
  - `Notable move` (Caution) when `2 <= |dayChangePct| < 5`
  - `Volume spike` (Caution) when volume is at least 2.0× the previous 20-day average
  - `New 20-day high` / `New 20-day low` (Info) when the close is strictly outside the previous 20-day closing range
- a fact-only sentence such as `ALPHAENG closed at ₹1,412.71, up 3.20%, on 2.6 times its 20-day average volume.`

A stock with fewer than 21 trading days up to the brief date is marked **Not enough history**. A stock that did not trade on the brief date is shown as a no-trade card with no flags.

## Repository layout

```
data/sample_data.csv     Sample prices used by local, Docker, and Neon setups
db/migrations/           Versioned SQL schema
db/migrate.py            Applies pending migrations
importer/                CSV validation, upsert, optional watchlist seed
api/                     NestJS API + brief engine
web/                     Next.js UI
docker-compose.yml       Postgres + migrate/import + API + web
```

## CSV quality: bad rows and duplicates

The sample file `data/sample_data.csv` has 445 data rows. The importer validates every row, skips invalid rows, and logs the CSV line number, symbol, date, and reason. Line numbers count the header as line 1.

Exact cases found in this file:

| Line | Symbol | Date | What was wrong | Handling |
| --- | --- | --- | --- | --- |
| 145 | BHARATCHEM | 2026-12-11 | `volume` is empty | Skipped as invalid. A later valid row for the same symbol/date (line 176) is kept. |
| 153 | ALPHAENG | 2026-11-04 | Exact duplicate of line 7 | First valid row kept; line 153 skipped and logged as an exact duplicate. |
| 322 | CORALBANK | 2026-13-01 | Month 13 is not a real calendar date | Skipped as an invalid ISO date. |
| 395 | EVERGREENFMCG | 2026-12-04 | `close = -5`, `high 2090 < low 2110`, and other OHLC breaks | Skipped as invalid. The valid row for that symbol/date on line 177 is kept. |

After those skips, 441 unique valid bars remain across 8 instruments. `HORIZONAUTO` has only 15 sessions (from 2026-11-27), which is the **Not enough history** case. `GANGAPHARMA` has no bar on 2026-12-04, which is the no-trade-on-date case if that symbol is on the watchlist.

Deduplication keeps the first **valid** row for a `(symbol, date)` pair. An earlier invalid row does not block a later valid row. Running the importer twice upserts the same keys and does not create duplicate `daily_prices` rows.

## Local setup with Docker Compose

```bash
docker compose up --build
```

That starts PostgreSQL, applies migrations, imports `data/sample_data.csv` with `--seed-watchlist`, then starts the API on [http://localhost:3001](http://localhost:3001) and the web app on [http://localhost:3000](http://localhost:3000).

The default seed watchlist is `ALPHAENG`, `BHARATCHEM`, `CORALBANK`, `DELTAPOWER`, `EVERGREENFMCG`, and `HORIZONAUTO`. Seeding runs only when the `watchlist` table is empty.

## Manual local setup

1. Start PostgreSQL and create a database.
2. Copy env files:

```bash
cp .env.example .env
cp api/.env.example api/.env
cp web/.env.example web/.env.local
```

3. Install and migrate:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r importer/requirements.txt
export DATABASE_URL=postgresql://brief:brief@localhost:5432/morning_brief
python db/migrate.py
python importer/import_data.py --seed-watchlist
```

4. Start the API:

```bash
cd api
npm install
npm run start:dev
```

5. Start the web app:

```bash
cd web
npm install
npm run dev
```

Useful checks:

```bash
# importer validation tests
pytest importer/tests

# brief engine + API unit tests
cd api && npm test && npm run typecheck && npm run lint && npm run build

# web
cd web && npm run typecheck && npm run lint && npm run build
```

Re-running `python importer/import_data.py` is safe. `--seed-watchlist` will not overwrite an existing watchlist.

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | Liveness plus a database ping |
| GET | `/instruments` | All known stocks |
| GET | `/watchlist` | Current watchlist |
| POST | `/watchlist` | Body `{ "symbol": "ALPHAENG" }`. 400 invalid, 404 unknown, 409 already present |
| DELETE | `/watchlist/:symbol` | 404 if the symbol is not on the watchlist |
| GET | `/brief?date=YYYY-MM-DD` | Defaults to the latest trade date. 400 invalid date, 404 date with no market data |

`GET /brief` returns `asOfDate`, `availableDates`, `sectorSummary`, and ordered `items`.

## Deploying to Vercel + Neon

1. Create a Neon database and copy the connection string (`sslmode=require`).
2. From a machine that can reach Neon:

```bash
export DATABASE_URL='postgresql://...neon.tech/neondb?sslmode=require'
pip install -r importer/requirements.txt
python db/migrate.py
python importer/import_data.py --seed-watchlist
```

3. Deploy the API as its own Vercel project with **Root Directory** `api`. Set `DATABASE_URL` and `CORS_ORIGIN` (the web origin). `api/vercel.json` routes every path to the serverless handler in `api/api/index.ts`.
4. Deploy the web app as a second Vercel project with **Root Directory** `web`. Set `NEXT_PUBLIC_API_URL` to the API deployment URL.

The same NestJS code also runs as a normal Node server (`npm run start` in `api/`) for Docker Compose or Render.

## Design decisions

- **Migrations are SQL files**, applied by `db/migrate.py` and recorded in `schema_migrations`. The API never creates tables by hand.
- **The importer is the data-quality gate.** Database checks repeat the OHLC rules, but bad CSV rows never reach the insert path.
- **The brief engine is pure TypeScript.** It receives prices and a date, and returns cards. No I/O, no hard-coded results, no model calls.
- **"Previous 20 days"** means the 20 sessions for that stock strictly before the brief date. The brief date itself is excluded from the high/low and average-volume windows.
- **Card order** is highest flag level, then absolute day change, then symbol. History-short and no-trade cards sort after normal cards.
- **Sentences are templates.** They report close, direction, and volume ratio only.
- **Watchlist POST is not silently idempotent.** A repeat add returns 409 so the UI can show a clear conflict if two tabs race.

## What I would improve with more time

- End-to-end tests against a disposable Postgres instance in CI
- Persist brief snapshots so a date can be replayed even if later imports correct a bar
- Stronger Neon/Vercel preview wiring (migrate on deploy, preview CORS)
- Accessibility pass on the date picker and watchlist buttons
- Optional pagination if the instrument universe grows beyond this sample

## Time spent

About 6 hours.
