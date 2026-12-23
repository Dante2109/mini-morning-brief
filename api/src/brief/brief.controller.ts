import { Controller, Get, Query } from '@nestjs/common';
import { BriefQueryDto } from './dto/brief-query.dto';
import { BriefService } from './brief.service';

@Controller('brief')
export class BriefController {
  constructor(private readonly brief: BriefService) {}

  @Get()
  getBrief(@Query() query: BriefQueryDto) {
    return this.brief.getBrief(query.date);
  }
}
