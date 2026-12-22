import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.module.js';
import type { AuthUser } from '../auth/types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateGateDto, UpdateGateDto } from './dto/gate.dto.js';

@Injectable()
export class GatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async ensureEvent(eventId: string): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true },
    });
    if (!event) throw new NotFoundException('Event not found');
  }

  async listByEvent(eventId: string) {
    await this.ensureEvent(eventId);
    return this.prisma.gate.findMany({
      where: { eventId },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { assignments: true, scanLogs: true } },
      },
    });
  }

  async create(
    eventId: string,
    dto: CreateGateDto,
    actor: AuthUser,
    req?: Request,
  ) {
    await this.ensureEvent(eventId);
    const name = dto.name.trim();
    const gates = await this.prisma.gate.findMany({
      where: { eventId },
      select: { id: true, name: true },
    });
    if (gates.some((g) => g.name.toLowerCase() === name.toLowerCase())) {
      throw new ConflictException('A gate with this name already exists for this event');
    }
    const gate = await this.prisma.gate.create({
      data: { eventId, name, isActive: dto.isActive ?? true },
    });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'gate.created',
      entityType: 'Gate',
      entityId: gate.id,
      metadata: { eventId, name },
      req,
    });
    return gate;
  }

  async update(
    id: string,
    dto: UpdateGateDto,
    actor: AuthUser,
    req?: Request,
  ) {
    const existing = await this.prisma.gate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Gate not found');

    const data: { name?: string; isActive?: boolean } = {};
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      const gates = await this.prisma.gate.findMany({
        where: { eventId: existing.eventId },
        select: { id: true, name: true },
      });
      if (
        gates.some(
          (g) => g.id !== id && g.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        throw new ConflictException(
          'A gate with this name already exists for this event',
        );
      }
      data.name = name;
    }
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const gate = await this.prisma.gate.update({ where: { id }, data });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'gate.updated',
      entityType: 'Gate',
      entityId: id,
      metadata: { eventId: existing.eventId },
      req,
    });
    return gate;
  }

  async remove(id: string, actor: AuthUser, req?: Request) {
    const existing = await this.prisma.gate.findUnique({
      where: { id },
      include: { _count: { select: { assignments: true, scanLogs: true, tickets: true } } },
    });
    if (!existing) throw new NotFoundException('Gate not found');
    if (
      existing._count.assignments > 0 ||
      existing._count.scanLogs > 0 ||
      existing._count.tickets > 0
    ) {
      throw new BadRequestException(
        'Gate is in use by staff or scan history; deactivate it instead',
      );
    }
    await this.prisma.gate.delete({ where: { id } });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'gate.deleted',
      entityType: 'Gate',
      entityId: id,
      metadata: { eventId: existing.eventId, name: existing.name },
      req,
    });
    return { success: true };
  }
}
