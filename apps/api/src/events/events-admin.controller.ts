import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { MongoIdPipe } from '../common/pipes/mongo-id.pipe.js';
import type { AuthUser } from '../auth/types.js';
import { EventsService } from './events.service.js';
import { CreateEventDto } from './dto/event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { AdminListEventsQueryDto } from './dto/list-query.dto.js';

@Roles(Role.ADMIN)
@Controller('admin/events')
export class AdminEventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  list(@Query() query: AdminListEventsQueryDto) {
    return this.events.adminList(query);
  }

  @Post()
  create(
    @Body() dto: CreateEventDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.events.create(dto, user, req);
  }

  @Get(':id')
  get(@Param('id', MongoIdPipe) id: string) {
    return this.events.adminGet(id);
  }

  @Patch(':id')
  update(
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: UpdateEventDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.events.update(id, dto, user, req);
  }

  @HttpCode(200)
  @Post(':id/publish')
  publish(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.events.publish(id, user, req);
  }

  @HttpCode(200)
  @Post(':id/deactivate')
  deactivate(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.events.deactivate(id, user, req);
  }

  @Delete(':id')
  remove(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.events.remove(id, user, req);
  }
}
