import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface Instrument {
  symbol: string;
  name: string;
  sector: string;
}

@Injectable()
export class InstrumentsService {
  constructor(private readonly db: DatabaseService) {}

  async findAll(): Promise<Instrument[]> {
    const result = await this.db.query<Instrument>(
      'SELECT symbol, name, sector FROM instruments ORDER BY symbol ASC',
    );
    return result.rows;
  }

  async findBySymbol(symbol: string): Promise<Instrument | null> {
    const result = await this.db.query<Instrument>(
      'SELECT symbol, name, sector FROM instruments WHERE symbol = $1',
      [symbol],
    );
    return result.rows[0] ?? null;
  }
}
