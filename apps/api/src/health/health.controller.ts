import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check() {
    await this.prisma.user.findFirst({ select: { id: true } });
    return {
      status: 'ok',
      service: 'gatepass-api',
      database: 'connected',
      timestamp: new Date().toISOString(),
    };
  }
}
