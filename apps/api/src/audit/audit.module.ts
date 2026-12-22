import { Global, Injectable, Logger, Module } from '@nestjs/common';
import type { Prisma, Role } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { getClientIp, getUserAgent } from '../common/utils/request-meta.js';
import { AuditController } from './audit.controller.js';

export interface AuditEntry {
  actorId?: string;
  actorRole?: Role;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Prisma.InputJsonValue;
  req?: Request;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Fire-and-forget audit trail; never blocks or breaks the request. */
  log(entry: AuditEntry): void {
    this.prisma.activityLog
      .create({
        data: {
          actorId: entry.actorId ?? null,
          actorRole: entry.actorRole ?? null,
          action: entry.action,
          entityType: entry.entityType ?? null,
          entityId: entry.entityId ?? null,
          metadata: entry.metadata,
          ip: getClientIp(entry.req) ?? null,
          userAgent: getUserAgent(entry.req) ?? null,
        },
      })
      .catch((err: unknown) => {
        this.logger.warn(
          `Failed to write audit log (${entry.action}): ${(err as Error).message}`,
        );
      });
  }
}

@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
