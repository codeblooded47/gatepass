import { Controller, Get, Param, Query } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator.js';
import { EventsService } from './events.service.js';
import { ListEventsQueryDto } from './dto/list-query.dto.js';

@Public()
@Controller('events')
export class EventsPublicController {
  constructor(private readonly events: EventsService) {}

  @Get()
  list(@Query() query: ListEventsQueryDto) {
    return this.events.listPublic(query);
  }

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.events.getPublicBySlug(slug);
  }
}
