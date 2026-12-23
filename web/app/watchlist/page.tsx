'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Instrument,
  addToWatchlist,
  getInstruments,
  getWatchlist,
  removeFromWatchlist,
} from '@/lib/api';

export default function WatchlistPage() {
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  async function refresh() {
    const [all, watch] = await Promise.all([getInstruments(), getWatchlist()]);
    setInstruments(all);
    setWatched(new Set(watch.map((item) => item.symbol)));
  }

  useEffect(() => {
    refresh()
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load instruments');
      })
      .finally(() => setLoading(false));
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return instruments;
    return instruments.filter((item) =>
      `${item.symbol} ${item.name} ${item.sector}`.toLowerCase().includes(needle),
    );
  }, [instruments, query]);

  async function toggle(symbol: string) {
    setPending(symbol);
    setError(null);
    try {
      if (watched.has(symbol)) {
        await removeFromWatchlist(symbol);
      } else {
        await addToWatchlist(symbol);
      }
      await refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update watchlist');
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5">
        <p className="text-sm uppercase tracking-[0.16em] text-tide">Coverage</p>
        <h1 className="mt-1 font-serif text-3xl text-navy">Watchlist</h1>
        <p className="mt-2 text-sm leading-6 text-ink/70">
          Add or remove stocks. The brief on the home page uses this list.
        </p>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter by symbol, name, or sector"
          className="mt-4 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm"
        />
      </section>

      {loading ? <p className="text-sm text-ink/60">Loading stocks…</p> : null}
      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      ) : null}

      <section className="grid gap-3">
        {visible.map((item) => {
          const onList = watched.has(item.symbol);
          return (
            <article
              key={item.symbol}
              className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4 shadow-card"
            >
              <div className="min-w-0">
                <h2 className="font-semibold">{item.symbol}</h2>
                <p className="truncate text-sm text-ink/70">{item.name}</p>
                <span className="mt-2 inline-flex rounded-full bg-paper px-2 py-0.5 text-xs text-ink/70">
                  {item.sector}
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggle(item.symbol)}
                disabled={pending === item.symbol}
                className={`shrink-0 rounded-full px-3 py-2 text-sm font-semibold ${
                  onList
                    ? 'bg-red-50 text-red-800 hover:bg-red-100'
                    : 'bg-navy text-white hover:bg-navy/90'
                } disabled:opacity-60`}
              >
                {pending === item.symbol ? 'Saving…' : onList ? 'Remove' : 'Add'}
              </button>
            </article>
          );
        })}
      </section>
    </div>
  );
}
