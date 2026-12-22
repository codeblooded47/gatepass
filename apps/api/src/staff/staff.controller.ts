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
import { StaffService } from './staff.service.js';
import {
  AssignGateDto,
  CreateStaffDto,
  UpdateStaffDto,
} from './dto/staff.dto.js';

@Roles(Role.ADMIN)
@Controller('admin/staff')
export class AdminStaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list() {
    return this.staff.list();
  }

  @Post()
  create(
    @Body() dto: CreateStaffDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.staff.create(dto, user, req);
  }

  @Get(':id')
  get(@Param('id', MongoIdPipe) id: string) {
    return this.staff.getById(id);
  }

  @Patch(':id')
  update(
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: UpdateStaffDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.staff.update(id, dto, user, req);
  }

  @Post(':id/assignments')
  assignGate(
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: AssignGateDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.staff.assignGate(id, dto, user, req);
  }

  @Delete(':id/assignments/:assignmentId')
  removeAssignment(
    @Param('id', MongoIdPipe) id: string,
    @Param('assignmentId', MongoIdPipe) assignmentId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.staff.removeAssignment(id, assignmentId, user, req);
  }
}

@Roles(Role.STAFF, Role.ADMIN)
@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.staff.me(user.id);
  }
}
