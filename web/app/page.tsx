'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { BriefCard } from '@/components/BriefCard';
import { BriefResponse, formatAsOfDate, getBrief } from '@/lib/api';

export default function BriefPage() {
  const [date, setDate] = useState<string>('');
  const [brief, setBrief] = useState<BriefResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getBrief(date || undefined)
      .then((data) => {
        if (cancelled) return;
        setBrief(data);
        if (!date) setDate(data.asOfDate);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the brief');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  const dates = useMemo(() => [...(brief?.availableDates ?? [])].reverse(), [brief]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.16em] text-tide">Watchlist brief</p>
            <h1 className="mt-1 font-serif text-3xl text-navy">
              {brief ? `Data as of ${formatAsOfDate(brief.asOfDate)}` : 'Morning brief'}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-ink/70">
              Each card reports the close, day change, volume versus the prior 20 sessions, and any
              threshold flags. Nothing here is a recommendation.
            </p>
          </div>
          <label className="flex w-full flex-col gap-1 text-sm sm:w-52">
            <span className="text-ink/60">Trading date</span>
            <select
              className="rounded-xl border border-line bg-white px-3 py-2"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              disabled={!brief}
            >
              {dates.map((value) => (
                <option key={value} value={value}>
                  {formatAsOfDate(value)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {brief && brief.sectorSummary.length > 0 ? (
        <section className="rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/55">
            Sector summary
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {brief.sectorSummary.map((row) => (
              <div
                key={row.sector}
                className="flex items-center justify-between rounded-xl bg-paper px-3 py-2 text-sm"
              >
                <span className="font-medium">{row.sector}</span>
                <span className="text-ink/70">
                  <span className="text-emerald-700">{row.up} up</span>
                  {' · '}
                  <span className="text-red-700">{row.down} down</span>
                  {' · '}
                  {row.unchanged} unchanged
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {loading ? <p className="text-sm text-ink/60">Loading brief…</p> : null}
      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      ) : null}

      {!loading && brief && brief.items.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-line bg-card p-6 text-center shadow-card">
          <h2 className="font-serif text-2xl text-navy">Your watchlist is empty</h2>
          <p className="mt-2 text-sm text-ink/70">
            Add a few stocks to generate the morning brief.
          </p>
          <Link
            href="/watchlist"
            className="mt-4 inline-flex rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
          >
            Go to watchlist
          </Link>
        </section>
      ) : null}

      <section className="grid gap-4">
        {brief?.items.map((item) => <BriefCard key={item.symbol} item={item} />)}
      </section>
    </div>
  );
}
