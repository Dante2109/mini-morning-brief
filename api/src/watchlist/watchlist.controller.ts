import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { AddWatchlistDto } from './dto/add-watchlist.dto';
import { WatchlistService } from './watchlist.service';

@Controller('watchlist')
export class WatchlistController {
  constructor(private readonly watchlist: WatchlistService) {}

  @Get()
  list() {
    return this.watchlist.findAll();
  }

  @Post()
  add(@Body() body: AddWatchlistDto) {
    return this.watchlist.add(body.symbol);
  }

  @Delete(':symbol')
  remove(@Param('symbol') symbol: string) {
    return this.watchlist.remove(symbol.trim().toUpperCase());
  }
}
