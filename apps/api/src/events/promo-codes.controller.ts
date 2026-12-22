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
import { PromoCodesService } from './promo-codes.service.js';
import {
  CreatePromoCodeDto,
  UpdatePromoCodeDto,
} from './dto/promo-code.dto.js';

@Roles(Role.ADMIN)
@Controller('admin/promo-codes')
export class AdminPromoCodesController {
  constructor(private readonly promoCodes: PromoCodesService) {}

  @Get()
  list() {
    return this.promoCodes.list();
  }

  @Post()
  create(
    @Body() dto: CreatePromoCodeDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.promoCodes.create(dto, user, req);
  }

  @Patch(':id')
  update(
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: UpdatePromoCodeDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.promoCodes.update(id, dto, user, req);
  }

  @Delete(':id')
  remove(
    @Param('id', MongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.promoCodes.remove(id, user, req);
  }
}
