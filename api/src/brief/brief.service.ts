import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { isIsoDate } from '../common/iso-date';
import {
  BriefItem,
  PriceBar,
  SectorSummaryRow,
  WatchlistInstrument,
  buildBrief,
  buildSectorSummary,
} from './brief-engine';

export interface BriefResponse {
  asOfDate: string;
  availableDates: string[];
  sectorSummary: SectorSummaryRow[];
  items: BriefItem[];
}

@Injectable()
export class BriefService {
  constructor(private readonly db: DatabaseService) {}

  async getAvailableDates(): Promise<string[]> {
    const result = await this.db.query<{ trade_date: string }>(
      `SELECT DISTINCT trade_date::text AS trade_date
       FROM daily_prices
       ORDER BY trade_date ASC`,
    );
    return result.rows.map((row) => row.trade_date);
  }

  async getLatestDate(): Promise<string | null> {
    const result = await this.db.query<{ trade_date: string | null }>(
      `SELECT MAX(trade_date)::text AS trade_date FROM daily_prices`,
    );
    return result.rows[0]?.trade_date ?? null;
  }

  async getBrief(date?: string): Promise<BriefResponse> {
    if (date !== undefined && !isIsoDate(date)) {
      throw new BadRequestException('date must be a real calendar date in YYYY-MM-DD format');
    }

    const availableDates = await this.getAvailableDates();
    if (availableDates.length === 0) {
      throw new NotFoundException('No market data is available');
    }

    const asOfDate = date ?? (await this.getLatestDate());
    if (!asOfDate) {
      throw new NotFoundException('No market data is available');
    }
    if (!availableDates.includes(asOfDate)) {
      throw new NotFoundException(`No market data for ${asOfDate}`);
    }

    const instruments = await this.loadWatchlistHistory(asOfDate);
    const items = buildBrief(instruments, asOfDate);
    return {
      asOfDate,
      availableDates,
      sectorSummary: buildSectorSummary(items),
      items,
    };
  }

  private async loadWatchlistHistory(asOfDate: string): Promise<WatchlistInstrument[]> {
    const watch = await this.db.query<{ symbol: string; name: string; sector: string }>(
      `SELECT w.symbol, i.name, i.sector
       FROM watchlist w
       JOIN instruments i ON i.symbol = w.symbol
       ORDER BY w.symbol ASC`,
    );

    if (watch.rows.length === 0) {
      return [];
    }

    const symbols = watch.rows.map((row) => row.symbol);
    const prices = await this.db.query<{
      symbol: string;
      trade_date: string;
      close: string;
      volume: string;
    }>(
      `SELECT symbol, trade_date::text AS trade_date, close::text AS close, volume::text AS volume
       FROM daily_prices
       WHERE symbol = ANY($1::text[])
         AND trade_date <= $2::date
       ORDER BY symbol ASC, trade_date ASC`,
      [symbols, asOfDate],
    );

    const bySymbol = new Map<string, PriceBar[]>();
    for (const row of prices.rows) {
      const list = bySymbol.get(row.symbol) ?? [];
      list.push({
        tradeDate: row.trade_date,
        close: Number(row.close),
        volume: Number(row.volume),
      });
      bySymbol.set(row.symbol, list);
    }

    return watch.rows.map((row) => ({
      symbol: row.symbol,
      name: row.name,
      sector: row.sector,
      prices: bySymbol.get(row.symbol) ?? [],
    }));
  }
}
