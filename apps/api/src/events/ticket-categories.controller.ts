import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { MongoIdPipe } from '../common/pipes/mongo-id.pipe.js';
import type { AuthUser } from '../auth/types.js';
import { TicketCategoriesService } from './ticket-categories.service.js';
import {
  CreateTicketCategoryDto,
  UpdateTicketCategoryDto,
} from './dto/ticket-category.dto.js';

@Roles(Role.ADMIN)
@Controller('admin')
export class AdminTicketCategoriesController {
  constructor(private readonly categories: TicketCategoriesService) {}

  @Get('events/:eventId/ticket-categories')
  list(@Param('eventId', MongoIdPipe) eventId: string) {
    return this.categories.listByEvent(eventId);
  }

  @Post('events/:eventId/ticket-categories')
  create(
    @Param('eventId', MongoIdPipe) eventId: string,
    @Body() dto: CreateTicketCategoryDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.categories.create(eventId, dto, user, req);
  }

  @Patch('ticket-categories/:id')
  update(
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: UpdateTicketCategoryDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.categories.update(id, dto, user, req);
  }

  @Delete('ticket-categories/:id')
  remove(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.categories.remove(id, user, req);
  }
}
