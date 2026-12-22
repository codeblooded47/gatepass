import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import type { AuthUser } from '../auth/types.js';
import { RecentScansQueryDto, ScanDto } from './dto/scan.dto.js';
import { ScannerService } from './scanner.service.js';

@Roles(Role.STAFF, Role.ADMIN)
@Controller('staff')
export class ScannerController {
  constructor(private readonly scanner: ScannerService) {}

  @Get('gates')
  gates(@CurrentUser() user: AuthUser) {
    return this.scanner.gatesFor(user);
  }

  @Post('scan')
  scan(
    @CurrentUser() user: AuthUser,
    @Body() dto: ScanDto,
    @Req() req: Request,
  ) {
    return this.scanner.scan(user, dto, req);
  }

  @Get('scans')
  scans(@CurrentUser() user: AuthUser, @Query() query: RecentScansQueryDto) {
    return this.scanner.recentScans(user, query.limit ?? 20);
  }
}
