import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventStatus, Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.module.js';
import type { AuthUser } from '../auth/types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateEventDto } from './dto/event.dto.js';
import type {
  AdminListEventsQueryDto,
  ListEventsQueryDto,
} from './dto/list-query.dto.js';
import type { UpdateEventDto } from './dto/update-event.dto.js';

function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'event';
}

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private validateDates(
    startsAt: Date,
    endsAt?: Date | null,
    doorsOpenAt?: Date | null,
  ): void {
    if (Number.isNaN(startsAt.getTime())) {
      throw new BadRequestException('Invalid start date');
    }
    if (endsAt && endsAt <= startsAt) {
      throw new BadRequestException('endsAt must be after startsAt');
    }
    if (doorsOpenAt && doorsOpenAt > startsAt) {
      throw new BadRequestException('doorsOpenAt must be at or before startsAt');
    }
  }

  private async uniqueSlug(title: string): Promise<string> {
    const base = slugify(title);
    let slug = base;
    for (let i = 0; i < 6; i++) {
      const exists = await this.prisma.event.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!exists) return slug;
      slug = `${base}-${randomBytes(3).toString('hex')}`;
    }
    return `${base}-${randomBytes(6).toString('hex')}`;
  }

  async listPublic(query: ListEventsQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 12, 50);
    const where: Prisma.EventWhereInput = {
      status: EventStatus.PUBLISHED,
      startsAt: { gte: new Date() },
    };
    if (query.featured === 'true') where.isFeatured = true;
    if (query.search) {
      where.OR = [
        { title: { contains: query.search } },
        { city: { contains: query.search } },
        { venueName: { contains: query.search } },
        { category: { contains: query.search } },
      ];
    }

    const [total, events] = await Promise.all([
      this.prisma.event.count({ where }),
      this.prisma.event.findMany({
        where,
        orderBy: { startsAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          ticketCategories: {
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
          },
        },
      }),
    ]);

    return {
      items: events.map((event) => this.toPublicEvent(event)),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getPublicBySlug(slug: string) {
    if (!slug || slug.length > 120) throw new NotFoundException('Event not found');
    const event = await this.prisma.event.findFirst({
      where: { slug, status: EventStatus.PUBLISHED },
      include: {
        ticketCategories: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    return this.toPublicEvent(event);
  }

  private toPublicEvent(
    event: Prisma.EventGetPayload<{ include: { ticketCategories: true } }>,
  ) {
    const categories = event.ticketCategories
      .filter((c) => c.isActive)
      .map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        pricePaise: c.pricePaise,
        admitCount: c.admitCount,
        maxPerBooking: c.maxPerBooking,
        remaining: Math.max(0, c.capacity - c.soldCount),
        isSoldOut: c.soldCount >= c.capacity,
      }));
    const available = categories.filter((c) => c.remaining > 0);
    const fromPricePaise =
      available.length > 0
        ? Math.min(...available.map((c) => c.pricePaise))
        : null;
    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      tagline: event.tagline,
      description: event.description,
      category: event.category,
      artists: event.artists,
      venueName: event.venueName,
      venueAddress: event.venueAddress,
      city: event.city,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      doorsOpenAt: event.doorsOpenAt,
      bannerUrl: event.bannerUrl,
      gallery: event.gallery,
      isFeatured: event.isFeatured,
      ticketCategories: categories,
      fromPricePaise,
    };
  }

  async adminList(query: AdminListEventsQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 50);
    const where: Prisma.EventWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { title: { contains: query.search } },
        { city: { contains: query.search } },
        { venueName: { contains: query.search } },
      ];
    }

    const [total, events] = await Promise.all([
      this.prisma.event.count({ where }),
      this.prisma.event.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          ticketCategories: true,
          _count: { select: { bookings: true, tickets: true } },
        },
      }),
    ]);

    return {
      items: events.map((event) => ({
        ...event,
        minPricePaise:
          event.ticketCategories.length > 0
            ? Math.min(...event.ticketCategories.map((c) => c.pricePaise))
            : null,
        ticketCategories: undefined,
      })),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async adminGet(id: string) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        ticketCategories: { orderBy: { sortOrder: 'asc' } },
        gates: { orderBy: { name: 'asc' } },
        _count: { select: { bookings: true, tickets: true, scanLogs: true } },
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  async create(dto: CreateEventDto, actor: AuthUser, req?: Request) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    const doorsOpenAt = dto.doorsOpenAt ? new Date(dto.doorsOpenAt) : null;
    this.validateDates(startsAt, endsAt, doorsOpenAt);

    const slug = await this.uniqueSlug(dto.title);
    const data: Prisma.EventCreateInput = {
      slug,
      title: dto.title,
      tagline: dto.tagline ?? null,
      description: dto.description,
      category: dto.category ?? null,
      venueName: dto.venueName,
      venueAddress: dto.venueAddress,
      city: dto.city,
      startsAt,
      endsAt,
      doorsOpenAt,
      bannerUrl: dto.bannerUrl ?? null,
      isFeatured: dto.isFeatured ?? false,
      status: EventStatus.DRAFT,
    };
    if (dto.artists !== undefined) {
      data.artists = dto.artists as unknown as Prisma.InputJsonValue;
    }
    if (dto.gallery !== undefined) {
      data.gallery = dto.gallery as unknown as Prisma.InputJsonValue;
    }

    const event = await this.prisma.event.create({ data });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'event.created',
      entityType: 'Event',
      entityId: event.id,
      metadata: { title: event.title },
      req,
    });
    return this.adminGet(event.id);
  }

  async update(id: string, dto: UpdateEventDto, actor: AuthUser, req?: Request) {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Event not found');

    const startsAt =
      dto.startsAt !== undefined ? new Date(dto.startsAt) : existing.startsAt;
    const endsAt =
      dto.endsAt !== undefined
        ? dto.endsAt
          ? new Date(dto.endsAt)
          : null
        : existing.endsAt;
    const doorsOpenAt =
      dto.doorsOpenAt !== undefined
        ? dto.doorsOpenAt
          ? new Date(dto.doorsOpenAt)
          : null
        : existing.doorsOpenAt;
    this.validateDates(startsAt, endsAt, doorsOpenAt);

    const data: Prisma.EventUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.tagline !== undefined) data.tagline = dto.tagline;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.category !== undefined) data.category = dto.category;
    if (dto.venueName !== undefined) data.venueName = dto.venueName;
    if (dto.venueAddress !== undefined) data.venueAddress = dto.venueAddress;
    if (dto.city !== undefined) data.city = dto.city;
    if (dto.startsAt !== undefined) data.startsAt = startsAt;
    if (dto.endsAt !== undefined) data.endsAt = endsAt;
    if (dto.doorsOpenAt !== undefined) data.doorsOpenAt = doorsOpenAt;
    if (dto.bannerUrl !== undefined) data.bannerUrl = dto.bannerUrl || null;
    if (dto.isFeatured !== undefined) data.isFeatured = dto.isFeatured;
    if (dto.artists !== undefined) {
      data.artists = dto.artists as unknown as Prisma.InputJsonValue;
    }
    if (dto.gallery !== undefined) {
      data.gallery = dto.gallery as unknown as Prisma.InputJsonValue;
    }

    await this.prisma.event.update({ where: { id }, data });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'event.updated',
      entityType: 'Event',
      entityId: id,
      req,
    });
    return this.adminGet(id);
  }

  async publish(id: string, actor: AuthUser, req?: Request) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: { ticketCategories: { where: { isActive: true } } },
    });
    if (!event) throw new NotFoundException('Event not found');
    if (event.status === EventStatus.PUBLISHED) return this.adminGet(id);
    if (event.startsAt <= new Date()) {
      throw new BadRequestException(
        'Cannot publish an event that has already started',
      );
    }
    if (event.ticketCategories.length === 0) {
      throw new BadRequestException(
        'Add at least one active ticket category before publishing',
      );
    }
    await this.prisma.event.update({
      where: { id },
      data: {
        status: EventStatus.PUBLISHED,
        publishedAt: event.publishedAt ?? new Date(),
      },
    });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'event.published',
      entityType: 'Event',
      entityId: id,
      metadata: { title: event.title },
      req,
    });
    return this.adminGet(id);
  }

  async deactivate(id: string, actor: AuthUser, req?: Request) {
    const event = await this.prisma.event.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Event not found');
    if (event.status !== EventStatus.DEACTIVATED) {
      await this.prisma.event.update({
        where: { id },
        data: { status: EventStatus.DEACTIVATED },
      });
      this.audit.log({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'event.deactivated',
        entityType: 'Event',
        entityId: id,
        metadata: { title: event.title },
        req,
      });
    }
    return this.adminGet(id);
  }

  async remove(id: string, actor: AuthUser, req?: Request) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        _count: {
          select: { bookings: true, scanLogs: true, staffAssignments: true },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    if (event._count.bookings > 0 || event._count.scanLogs > 0) {
      throw new BadRequestException(
        'Event has bookings or scan history; deactivate it instead',
      );
    }

    await this.prisma.$transaction([
      this.prisma.staffAssignment.deleteMany({ where: { eventId: id } }),
      this.prisma.ticketCategory.deleteMany({ where: { eventId: id } }),
      this.prisma.gate.deleteMany({ where: { eventId: id } }),
      this.prisma.promoCode.deleteMany({ where: { eventId: id } }),
      this.prisma.event.delete({ where: { id } }),
    ]);
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'event.deleted',
      entityType: 'Event',
      entityId: id,
      metadata: { title: event.title },
      req,
    });
    return { success: true };
  }
}
