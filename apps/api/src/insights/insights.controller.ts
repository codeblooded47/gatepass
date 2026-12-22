import { Controller, Get, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator.js';
import { LiveQueryDto } from './dto/live-query.dto.js';
import { InsightsService } from './insights.service.js';

@Roles(Role.ADMIN)
@Controller('admin')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('dashboard')
  dashboard() {
    return this.insights.dashboard();
  }

  @Get('finance')
  finance() {
    return this.insights.finance();
  }

  @Get('live')
  live(@Query() query: LiveQueryDto) {
    return this.insights.live(query.eventId);
  }
}
