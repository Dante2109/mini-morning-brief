export type FlagLevel = 'Critical' | 'Caution' | 'Info';
export type HighestFlagLevel = FlagLevel | 'None';
export type BriefStatus = 'ok' | 'not_enough_history' | 'no_trade';

export type FlagName =
  | 'Large move'
  | 'Notable move'
  | 'Volume spike'
  | 'New 20-day high'
  | 'New 20-day low';

export interface PriceBar {
  tradeDate: string;
  close: number;
  volume: number;
}

export interface WatchlistInstrument {
  symbol: string;
  name: string;
  sector: string;
  prices: PriceBar[];
}

export interface BriefFlag {
  name: FlagName;
  level: FlagLevel;
}

export interface BriefItem {
  symbol: string;
  name: string;
  sector: string;
  status: BriefStatus;
  close: number | null;
  previousClose: number | null;
  dayChangePct: number | null;
  volume: number | null;
  avgVolume20d: number | null;
  volumeRatio: number | null;
  high20d: number | null;
  low20d: number | null;
  flags: BriefFlag[];
  highestFlagLevel: HighestFlagLevel;
  sentence: string;
}

const FLAG_RANK: Record<HighestFlagLevel, number> = {
  Critical: 3,
  Caution: 2,
  Info: 1,
  None: 0,
};

const STATUS_RANK: Record<BriefStatus, number> = {
  ok: 1,
  no_trade: 0,
  not_enough_history: 0,
};

export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatInr(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPct(value: number): string {
  return roundTo(value, 2).toFixed(2);
}

export function formatVolumeRatio(value: number): string {
  return roundTo(value, 1).toFixed(1);
}

export function buildFactSentence(item: {
  symbol: string;
  status: BriefStatus;
  close: number | null;
  dayChangePct: number | null;
  volumeRatio: number | null;
  briefDate: string;
}): string {
  if (item.status === 'not_enough_history') {
    return `${item.symbol} does not have 21 trading days of history on or before ${item.briefDate}, so 20-day comparisons are not available.`;
  }
  if (item.status === 'no_trade') {
    return `${item.symbol} did not trade on ${item.briefDate}.`;
  }

  const close = item.close as number;
  const change = item.dayChangePct as number;
  const ratio = item.volumeRatio as number;
  const price = `₹${formatInr(close)}`;
  const times = formatVolumeRatio(ratio);
  const roundedChange = roundTo(change, 2);

  let move: string;
  if (roundedChange > 0) {
    move = `up ${formatPct(change)}%`;
  } else if (roundedChange < 0) {
    move = `down ${formatPct(Math.abs(change))}%`;
  } else {
    move = 'unchanged at 0.00%';
  }

  return `${item.symbol} closed at ${price}, ${move}, on ${times} times its 20-day average volume.`;
}

function highestLevel(flags: BriefFlag[]): HighestFlagLevel {
  if (flags.some((flag) => flag.level === 'Critical')) return 'Critical';
  if (flags.some((flag) => flag.level === 'Caution')) return 'Caution';
  if (flags.some((flag) => flag.level === 'Info')) return 'Info';
  return 'None';
}

export function evaluateFlags(metrics: {
  dayChangePct: number;
  volumeRatio: number;
  close: number;
  high20d: number;
  low20d: number;
}): BriefFlag[] {
  const flags: BriefFlag[] = [];
  const absChange = Math.abs(metrics.dayChangePct);

  if (absChange >= 5) {
    flags.push({ name: 'Large move', level: 'Critical' });
  } else if (absChange >= 2) {
    flags.push({ name: 'Notable move', level: 'Caution' });
  }

  if (metrics.volumeRatio >= 2.0) {
    flags.push({ name: 'Volume spike', level: 'Caution' });
  }
  if (metrics.close > metrics.high20d) {
    flags.push({ name: 'New 20-day high', level: 'Info' });
  }
  if (metrics.close < metrics.low20d) {
    flags.push({ name: 'New 20-day low', level: 'Info' });
  }
  return flags;
}

function sortPrices(prices: PriceBar[]): PriceBar[] {
  return [...prices].sort((a, b) => a.tradeDate.localeCompare(b.tradeDate));
}

export function buildBriefItem(
  instrument: WatchlistInstrument,
  briefDate: string,
): BriefItem {
  const history = sortPrices(instrument.prices).filter(
    (bar) => bar.tradeDate <= briefDate,
  );

  const base = {
    symbol: instrument.symbol,
    name: instrument.name,
    sector: instrument.sector,
  };

  if (history.length < 21) {
    const item: BriefItem = {
      ...base,
      status: 'not_enough_history',
      close: null,
      previousClose: null,
      dayChangePct: null,
      volume: null,
      avgVolume20d: null,
      volumeRatio: null,
      high20d: null,
      low20d: null,
      flags: [],
      highestFlagLevel: 'None',
      sentence: '',
    };
    item.sentence = buildFactSentence({ ...item, briefDate });
    return item;
  }

  const today = history.find((bar) => bar.tradeDate === briefDate);
  if (!today) {
    const item: BriefItem = {
      ...base,
      status: 'no_trade',
      close: null,
      previousClose: null,
      dayChangePct: null,
      volume: null,
      avgVolume20d: null,
      volumeRatio: null,
      high20d: null,
      low20d: null,
      flags: [],
      highestFlagLevel: 'None',
      sentence: '',
    };
    item.sentence = buildFactSentence({ ...item, briefDate });
    return item;
  }

  const previousDays = history.filter((bar) => bar.tradeDate < briefDate);
  const previousBar = previousDays[previousDays.length - 1];
  const previous20 = previousDays.slice(-20);

  const close = today.close;
  const previousClose = previousBar.close;
  const dayChangePct = ((close - previousClose) / previousClose) * 100;
  const avgVolume20d =
    previous20.reduce((sum, bar) => sum + bar.volume, 0) / previous20.length;
  const volumeRatio = today.volume / avgVolume20d;
  const high20d = Math.max(...previous20.map((bar) => bar.close));
  const low20d = Math.min(...previous20.map((bar) => bar.close));
  const flags = evaluateFlags({
    dayChangePct,
    volumeRatio,
    close,
    high20d,
    low20d,
  });

  const item: BriefItem = {
    ...base,
    status: 'ok',
    close,
    previousClose,
    dayChangePct,
    volume: today.volume,
    avgVolume20d,
    volumeRatio,
    high20d,
    low20d,
    flags,
    highestFlagLevel: highestLevel(flags),
    sentence: '',
  };
  item.sentence = buildFactSentence({ ...item, briefDate });
  return item;
}

export function compareBriefItems(a: BriefItem, b: BriefItem): number {
  const statusDiff = STATUS_RANK[b.status] - STATUS_RANK[a.status];
  if (statusDiff !== 0) return statusDiff;

  const flagDiff = FLAG_RANK[b.highestFlagLevel] - FLAG_RANK[a.highestFlagLevel];
  if (flagDiff !== 0) return flagDiff;

  const aMove = a.dayChangePct === null ? -1 : Math.abs(a.dayChangePct);
  const bMove = b.dayChangePct === null ? -1 : Math.abs(b.dayChangePct);
  if (bMove !== aMove) return bMove - aMove;

  return a.symbol.localeCompare(b.symbol);
}

export function buildBrief(
  instruments: WatchlistInstrument[],
  briefDate: string,
): BriefItem[] {
  return instruments
    .map((instrument) => buildBriefItem(instrument, briefDate))
    .sort(compareBriefItems);
}

export interface SectorSummaryRow {
  sector: string;
  up: number;
  down: number;
  unchanged: number;
}

export function buildSectorSummary(items: BriefItem[]): SectorSummaryRow[] {
  const bySector = new Map<string, SectorSummaryRow>();
  for (const item of items) {
    if (item.status !== 'ok' || item.dayChangePct === null) continue;
    const row = bySector.get(item.sector) ?? {
      sector: item.sector,
      up: 0,
      down: 0,
      unchanged: 0,
    };
    const rounded = roundTo(item.dayChangePct, 2);
    if (rounded > 0) row.up += 1;
    else if (rounded < 0) row.down += 1;
    else row.unchanged += 1;
    bySector.set(item.sector, row);
  }
  return [...bySector.values()].sort((a, b) => a.sector.localeCompare(b.sector));
}
