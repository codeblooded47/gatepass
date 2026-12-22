import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DiscountType, Prisma } from '@prisma/client';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.module.js';
import type { AuthUser } from '../auth/types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreatePromoCodeDto,
  UpdatePromoCodeDto,
} from './dto/promo-code.dto.js';

@Injectable()
export class PromoCodesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private validateRule(
    discountType: DiscountType,
    discountValue: number,
    validFrom: Date | null,
    validUntil: Date | null,
  ): void {
    if (discountType === DiscountType.PERCENT && discountValue > 100) {
      throw new BadRequestException(
        'Percent discount value must be between 1 and 100',
      );
    }
    if (validFrom && validUntil && validUntil <= validFrom) {
      throw new BadRequestException('validUntil must be after validFrom');
    }
  }

  async list() {
    return this.prisma.promoCode.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { event: { select: { id: true, title: true, slug: true } } },
    });
  }

  async create(dto: CreatePromoCodeDto, actor: AuthUser, req?: Request) {
    const validFrom = dto.validFrom ? new Date(dto.validFrom) : null;
    const validUntil = dto.validUntil ? new Date(dto.validUntil) : null;
    this.validateRule(dto.discountType, dto.discountValue, validFrom, validUntil);

    if (dto.eventId) {
      const event = await this.prisma.event.findUnique({
        where: { id: dto.eventId },
        select: { id: true },
      });
      if (!event) throw new NotFoundException('Event not found');
    }

    const existing = await this.prisma.promoCode.findUnique({
      where: { code: dto.code },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Promo code already exists');

    const promo = await this.prisma.promoCode.create({
      data: {
        code: dto.code,
        description: dto.description ?? null,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        maxDiscountPaise: dto.maxDiscountPaise ?? null,
        minOrderPaise: dto.minOrderPaise ?? null,
        maxUses: dto.maxUses ?? null,
        maxUsesPerCustomer: dto.maxUsesPerCustomer ?? null,
        validFrom,
        validUntil,
        isActive: dto.isActive ?? true,
        eventId: dto.eventId ?? null,
      },
      include: { event: { select: { id: true, title: true, slug: true } } },
    });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'promo_code.created',
      entityType: 'PromoCode',
      entityId: promo.id,
      metadata: { code: promo.code },
      req,
    });
    return promo;
  }

  async update(
    id: string,
    dto: UpdatePromoCodeDto,
    actor: AuthUser,
    req?: Request,
  ) {
    const existing = await this.prisma.promoCode.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promo code not found');

    const discountType = dto.discountType ?? existing.discountType;
    const discountValue = dto.discountValue ?? existing.discountValue;
    const validFrom =
      dto.validFrom !== undefined
        ? dto.validFrom
          ? new Date(dto.validFrom)
          : null
        : existing.validFrom;
    const validUntil =
      dto.validUntil !== undefined
        ? dto.validUntil
          ? new Date(dto.validUntil)
          : null
        : existing.validUntil;
    this.validateRule(discountType, discountValue, validFrom, validUntil);

    const data: Prisma.PromoCodeUpdateInput = {};
    if (dto.code !== undefined && dto.code !== existing.code) {
      const clash = await this.prisma.promoCode.findUnique({
        where: { code: dto.code },
        select: { id: true },
      });
      if (clash) throw new ConflictException('Promo code already exists');
      data.code = dto.code;
    }
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.discountType !== undefined) data.discountType = dto.discountType;
    if (dto.discountValue !== undefined) data.discountValue = dto.discountValue;
    if (dto.maxDiscountPaise !== undefined) {
      data.maxDiscountPaise = dto.maxDiscountPaise;
    }
    if (dto.minOrderPaise !== undefined) data.minOrderPaise = dto.minOrderPaise;
    if (dto.maxUses !== undefined) data.maxUses = dto.maxUses;
    if (dto.maxUsesPerCustomer !== undefined) {
      data.maxUsesPerCustomer = dto.maxUsesPerCustomer;
    }
    if (dto.validFrom !== undefined) data.validFrom = validFrom;
    if (dto.validUntil !== undefined) data.validUntil = validUntil;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.eventId !== undefined) {
      if (dto.eventId) {
        const event = await this.prisma.event.findUnique({
          where: { id: dto.eventId },
          select: { id: true },
        });
        if (!event) throw new NotFoundException('Event not found');
        data.event = { connect: { id: dto.eventId } };
      } else {
        data.event = { disconnect: true };
      }
    }

    const promo = await this.prisma.promoCode.update({
      where: { id },
      data,
      include: { event: { select: { id: true, title: true, slug: true } } },
    });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'promo_code.updated',
      entityType: 'PromoCode',
      entityId: id,
      metadata: { code: promo.code },
      req,
    });
    return promo;
  }

  async remove(id: string, actor: AuthUser, req?: Request) {
    const existing = await this.prisma.promoCode.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promo code not found');
    if (existing.usedCount > 0) {
      throw new BadRequestException(
        'Promo code has been redeemed; deactivate it instead of deleting',
      );
    }
    await this.prisma.promoCode.delete({ where: { id } });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'promo_code.deleted',
      entityType: 'PromoCode',
      entityId: id,
      metadata: { code: existing.code },
      req,
    });
    return { success: true };
  }
}
