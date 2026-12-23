import type { BriefFlag } from '@/lib/api';

const STYLES: Record<BriefFlag['level'], string> = {
  Critical: 'bg-red-100 text-red-800 ring-red-200',
  Caution: 'bg-amber-100 text-amber-900 ring-amber-200',
  Info: 'bg-sky-100 text-sky-800 ring-sky-200',
};

export function FlagBadge({ flag }: { flag: BriefFlag }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STYLES[flag.level]}`}
    >
      {flag.name}
    </span>
  );
}
