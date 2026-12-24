import { Module } from '@nestjs/common';
import { BriefModule } from './brief/brief.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { InstrumentsModule } from './instruments/instruments.module';
import { WatchlistModule } from './watchlist/watchlist.module';

@Module({
  imports: [
    DatabaseModule,
    InstrumentsModule,
    WatchlistModule,
    BriefModule,
    HealthModule,
  ],
})
export class AppModule {}
