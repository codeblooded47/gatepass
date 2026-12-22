import { Controller, Get, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ListAuditLogsQueryDto } from '../events/dto/list-query.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Roles(Role.ADMIN)
@Controller('admin/activity-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query() query: ListAuditLogsQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 30, 100);
    const [total, items] = await Promise.all([
      this.prisma.activityLog.count(),
      this.prisma.activityLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actor: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
    ]);
    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }
}
