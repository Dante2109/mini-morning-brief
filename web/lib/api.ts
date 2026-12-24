export type FlagLevel = 'Critical' | 'Caution' | 'Info';
export type BriefStatus = 'ok' | 'not_enough_history' | 'no_trade';

export interface Instrument {
  symbol: string;
  name: string;
  sector: string;
}

export interface WatchlistItem extends Instrument {
  addedAt: string;
}

export interface BriefFlag {
  name: string;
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
  highestFlagLevel: FlagLevel | 'None';
  sentence: string;
}

export interface SectorSummaryRow {
  sector: string;
  up: number;
  down: number;
  unchanged: number;
}

export interface BriefResponse {
  asOfDate: string;
  availableDates: string[];
  sectorSummary: SectorSummaryRow[];
  items: BriefItem[];
}

export interface ApiError {
  statusCode: number;
  error: string;
  message: string | string[];
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch {
    throw new Error('Could not reach the API. Check that the backend is running.');
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as ApiError;
      if (Array.isArray(body.message)) message = body.message.join(', ');
      else if (body.message) message = body.message;
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function getBrief(date?: string): Promise<BriefResponse> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return request<BriefResponse>(`/brief${query}`);
}

export function getInstruments(): Promise<Instrument[]> {
  return request<Instrument[]>('/instruments');
}

export function getWatchlist(): Promise<WatchlistItem[]> {
  return request<WatchlistItem[]>('/watchlist');
}

export function addToWatchlist(symbol: string): Promise<WatchlistItem> {
  return request<WatchlistItem>('/watchlist', {
    method: 'POST',
    body: JSON.stringify({ symbol }),
  });
}

export function removeFromWatchlist(symbol: string): Promise<{ symbol: string; removed: true }> {
  return request<{ symbol: string; removed: true }>(`/watchlist/${encodeURIComponent(symbol)}`, {
    method: 'DELETE',
  });
}

export function formatAsOfDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatInr(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPct(value: number): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(2)}%`;
}

export function formatRatio(value: number): string {
  return `${(Math.round((value + Number.EPSILON) * 100) / 100).toFixed(2)}×`;
}
