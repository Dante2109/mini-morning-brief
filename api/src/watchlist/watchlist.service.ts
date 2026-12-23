import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { InstrumentsService } from '../instruments/instruments.service';

export interface WatchlistItem {
  symbol: string;
  name: string;
  sector: string;
  addedAt: string;
}

@Injectable()
export class WatchlistService {
  constructor(
    private readonly db: DatabaseService,
    private readonly instruments: InstrumentsService,
  ) {}

  async findAll(): Promise<WatchlistItem[]> {
    const result = await this.db.query<{
      symbol: string;
      name: string;
      sector: string;
      added_at: Date;
    }>(
      `SELECT w.symbol, i.name, i.sector, w.added_at
       FROM watchlist w
       JOIN instruments i ON i.symbol = w.symbol
       ORDER BY w.added_at ASC, w.symbol ASC`,
    );
    return result.rows.map((row) => ({
      symbol: row.symbol,
      name: row.name,
      sector: row.sector,
      addedAt: new Date(row.added_at).toISOString(),
    }));
  }

  async add(symbol: string): Promise<WatchlistItem> {
    const instrument = await this.instruments.findBySymbol(symbol);
    if (!instrument) {
      throw new NotFoundException(`Unknown symbol ${symbol}`);
    }

    const existing = await this.db.query('SELECT symbol FROM watchlist WHERE symbol = $1', [
      symbol,
    ]);
    if (existing.rowCount) {
      throw new ConflictException(`${symbol} is already on the watchlist`);
    }

    const inserted = await this.db.query<{ added_at: Date }>(
      `INSERT INTO watchlist (symbol) VALUES ($1) RETURNING added_at`,
      [symbol],
    );
    return {
      ...instrument,
      addedAt: new Date(inserted.rows[0].added_at).toISOString(),
    };
  }

  async remove(symbol: string): Promise<{ symbol: string; removed: true }> {
    const result = await this.db.query('DELETE FROM watchlist WHERE symbol = $1', [symbol]);
    if (!result.rowCount) {
      throw new NotFoundException(`${symbol} is not on the watchlist`);
    }
    return { symbol, removed: true };
  }
}
