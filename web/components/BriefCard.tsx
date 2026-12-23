import { FlagBadge } from '@/components/FlagBadge';
import { BriefItem, formatInr, formatPct, formatRatio } from '@/lib/api';

function changeClass(value: number | null): string {
  if (value === null) return 'text-ink/70';
  if (value > 0) return 'text-emerald-700';
  if (value < 0) return 'text-red-700';
  return 'text-ink/70';
}

export function BriefCard({ item }: { item: BriefItem }) {
  const border =
    item.highestFlagLevel === 'Critical'
      ? 'border-l-red-500'
      : item.highestFlagLevel === 'Caution'
        ? 'border-l-amber-500'
        : item.highestFlagLevel === 'Info'
          ? 'border-l-sky-500'
          : 'border-l-line';

  return (
    <article className={`rounded-2xl border border-line border-l-4 ${border} bg-card p-4 shadow-card sm:p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{item.symbol}</h2>
          <p className="text-sm text-ink/70">
            {item.name} · {item.sector}
          </p>
        </div>
        {item.status === 'ok' && item.dayChangePct !== null ? (
          <p className={`text-lg font-semibold ${changeClass(item.dayChangePct)}`}>
            {formatPct(item.dayChangePct)}
          </p>
        ) : null}
      </div>

      {item.flags.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {item.flags.map((flag) => (
            <FlagBadge key={flag.name} flag={flag} />
          ))}
        </div>
      ) : null}

      {item.status === 'not_enough_history' ? (
        <p className="mt-4 rounded-xl bg-stone-100 px-3 py-2 text-sm text-ink/80">
          Not enough history
        </p>
      ) : null}

      {item.status === 'no_trade' ? (
        <p className="mt-4 rounded-xl bg-stone-100 px-3 py-2 text-sm text-ink/80">
          No trade on this date
        </p>
      ) : null}

      {item.status === 'ok' ? (
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-ink/55">Close</dt>
            <dd className="font-semibold">₹{formatInr(item.close ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-ink/55">Day change</dt>
            <dd className={`font-semibold ${changeClass(item.dayChangePct)}`}>
              {item.dayChangePct === null ? '—' : formatPct(item.dayChangePct)}
            </dd>
          </div>
          <div>
            <dt className="text-ink/55">Volume ratio</dt>
            <dd className="font-semibold">
              {item.volumeRatio === null ? '—' : formatRatio(item.volumeRatio)}
            </dd>
          </div>
          <div>
            <dt className="text-ink/55">20-day high / low</dt>
            <dd className="font-semibold">
              ₹{formatInr(item.high20d ?? 0)} / ₹{formatInr(item.low20d ?? 0)}
            </dd>
          </div>
        </dl>
      ) : null}

      <p className="mt-4 text-sm leading-6 text-ink/80">{item.sentence}</p>
    </article>
  );
}
