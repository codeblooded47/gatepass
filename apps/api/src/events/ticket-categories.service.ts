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
import type {
  CreateTicketCategoryDto,
  UpdateTicketCategoryDto,
} from './dto/ticket-category.dto.js';

@Injectable()
export class TicketCategoriesService {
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

  private async assertUniqueName(
    eventId: string,
    name: string,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.prisma.ticketCategory.findMany({
      where: { eventId },
      select: { id: true, name: true },
    });
    const lower = name.trim().toLowerCase();
    if (
      existing.some(
        (c) => c.id !== excludeId && c.name.trim().toLowerCase() === lower,
      )
    ) {
      throw new ConflictException(
        'A ticket category with this name already exists for this event',
      );
    }
  }

  async listByEvent(eventId: string) {
    await this.ensureEvent(eventId);
    return this.prisma.ticketCategory.findMany({
      where: { eventId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: { _count: { select: { tickets: true } } },
    });
  }

  async create(
    eventId: string,
    dto: CreateTicketCategoryDto,
    actor: AuthUser,
    req?: Request,
  ) {
    await this.ensureEvent(eventId);
    await this.assertUniqueName(eventId, dto.name);

    const category = await this.prisma.ticketCategory.create({
      data: {
        eventId,
        name: dto.name.trim(),
        description: dto.description ?? null,
        pricePaise: dto.pricePaise,
        admitCount: dto.admitCount ?? 1,
        capacity: dto.capacity,
        maxPerBooking: dto.maxPerBooking ?? 6,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ticket_category.created',
      entityType: 'TicketCategory',
      entityId: category.id,
      metadata: { eventId, name: category.name },
      req,
    });
    return category;
  }

  async update(
    id: string,
    dto: UpdateTicketCategoryDto,
    actor: AuthUser,
    req?: Request,
  ) {
    const existing = await this.prisma.ticketCategory.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Ticket category not found');

    if (dto.name !== undefined) {
      await this.assertUniqueName(existing.eventId, dto.name, id);
    }
    if (dto.capacity !== undefined && dto.capacity < existing.soldCount) {
      throw new BadRequestException(
        `Capacity cannot be lower than the ${existing.soldCount} units already sold`,
      );
    }

    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.pricePaise !== undefined) data.pricePaise = dto.pricePaise;
    if (dto.admitCount !== undefined) data.admitCount = dto.admitCount;
    if (dto.capacity !== undefined) data.capacity = dto.capacity;
    if (dto.maxPerBooking !== undefined) data.maxPerBooking = dto.maxPerBooking;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

    const category = await this.prisma.ticketCategory.update({
      where: { id },
      data,
    });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ticket_category.updated',
      entityType: 'TicketCategory',
      entityId: id,
      metadata: { eventId: existing.eventId },
      req,
    });
    return category;
  }

  async remove(id: string, actor: AuthUser, req?: Request) {
    const existing = await this.prisma.ticketCategory.findUnique({
      where: { id },
      include: { _count: { select: { tickets: true, bookingItems: true } } },
    });
    if (!existing) throw new NotFoundException('Ticket category not found');
    if (
      existing.soldCount > 0 ||
      existing._count.tickets > 0 ||
      existing._count.bookingItems > 0
    ) {
      throw new BadRequestException(
        'Ticket category has sales history; disable it instead of deleting',
      );
    }
    await this.prisma.ticketCategory.delete({ where: { id } });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ticket_category.deleted',
      entityType: 'TicketCategory',
      entityId: id,
      metadata: { eventId: existing.eventId, name: existing.name },
      req,
    });
    return { success: true };
  }
}
