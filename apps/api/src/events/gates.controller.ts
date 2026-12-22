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
import { GatesService } from './gates.service.js';
import { CreateGateDto, UpdateGateDto } from './dto/gate.dto.js';

@Roles(Role.ADMIN)
@Controller('admin')
export class AdminGatesController {
  constructor(private readonly gates: GatesService) {}

  @Get('events/:eventId/gates')
  list(@Param('eventId', MongoIdPipe) eventId: string) {
    return this.gates.listByEvent(eventId);
  }

  @Post('events/:eventId/gates')
  create(
    @Param('eventId', MongoIdPipe) eventId: string,
    @Body() dto: CreateGateDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.gates.create(eventId, dto, user, req);
  }

  @Patch('gates/:id')
  update(
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: UpdateGateDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.gates.update(id, dto, user, req);
  }

  @Delete('gates/:id')
  remove(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.gates.remove(id, user, req);
  }
}
