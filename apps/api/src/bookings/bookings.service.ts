import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  DiscountType,
  EventStatus,
  NotificationChannel,
  NotificationStatus,
  PaymentStatus,
  Prisma,
  RefundStatus,
  Role,
  TicketStatus,
  type PromoCode,
  type Referral,
  type TicketCategory,
} from '@prisma/client';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.module.js';
import type { AuthUser } from '../auth/types.js';
import { MailService } from '../mail/mail.module.js';
import {
  renderBookingConfirmedHtml,
  renderBookingRefundedHtml,
} from '../mail/email-templates.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AdminCreateBookingDto,
  AdminListBookingsQueryDto,
  AdminMarkPaidDto,
  BookingItemDto,
  CreateBookingDto,
  QuoteBookingDto,
  RefundBookingDto,
  VerifyPaymentDto,
} from './dto/booking.dto.js';
import { buildTicketsPdf } from './ticket-pdf.js';
import {
  buildTicketQrUrl,
  formatTicketCode,
  nextTicketSequence,
} from '../common/ticket-code.js';

/** Minutes a PENDING_PAYMENT booking holds seat inventory. */
const PENDING_HOLD_MINUTES = 15;
const PAYMENT_PLACEHOLDER_PREFIX = 'pending_';

interface PricedLine {
  categoryId: string;
  name: string;
  description: string | null;
  unitPricePaise: number;
  quantity: number;
  admitCount: number;
  lineTotalPaise: number;
}

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly payments: PaymentsService,
    private readonly mail: MailService,
  ) {}

  getConfig() {
    return {
      keyId: this.payments.publicKeyId,
      testBypass: this.payments.testBypassEnabled,
    };
  }

  /* ------------------------------ helpers ------------------------------ */

  private assertOwnerOrAdmin(
    booking: { customerId: string | null; accessToken?: string },
    user: AuthUser | undefined,
    accessToken?: string,
  ): void {
    if (user?.role === Role.ADMIN) return;
    if (user && booking.customerId && booking.customerId === user.id) return;
    if (accessToken && booking.accessToken) {
      const a = Buffer.from(accessToken);
      const b = Buffer.from(booking.accessToken);
      if (a.length === b.length && timingSafeEqual(a, b)) return;
    }
    throw new ForbiddenException('You do not have access to this booking');
  }

  private assertEventOnSale(event: { status: EventStatus; startsAt: Date }): void {
    if (event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException('This event is not on sale');
    }
    if (event.startsAt.getTime() <= Date.now()) {
      throw new BadRequestException('Ticket sales for this event have closed');
    }
  }

  private makeBookingCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(6);
    let code = '';
    for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
    return `SPT-${code}`;
  }

  private async uniqueBookingCode(): Promise<string> {
    for (let i = 0; i < 8; i++) {
      const code = this.makeBookingCode();
      const exists = await this.prisma.booking.findUnique({
        where: { bookingCode: code },
        select: { id: true },
      });
      if (!exists) return code;
    }
    return `SPT-${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  private async loadCategoriesForEvent(
    eventId: string,
    items: BookingItemDto[],
  ): Promise<Map<string, TicketCategory>> {
    const ids = [...new Set(items.map((i) => i.categoryId))];
    if (ids.length !== items.length) {
      throw new BadRequestException('Duplicate ticket category in booking');
    }
    const categories = await this.prisma.ticketCategory.findMany({
      where: { eventId, id: { in: ids } },
    });
    return new Map(categories.map((c) => [c.id, c]));
  }

  private priceItems(
    categoryMap: Map<string, TicketCategory>,
    items: BookingItemDto[],
  ): { lines: PricedLine[]; subtotalPaise: number } {
    const lines: PricedLine[] = [];
    let subtotalPaise = 0;
    for (const item of items) {
      const cat = categoryMap.get(item.categoryId);
      if (!cat || !cat.isActive) {
        throw new BadRequestException(
          'One of the selected ticket categories is not available',
        );
      }
      if (item.quantity > cat.maxPerBooking) {
        throw new BadRequestException(
          `You can book at most ${cat.maxPerBooking} × "${cat.name}" per order`,
        );
      }
      const remaining = Math.max(0, cat.capacity - cat.soldCount);
      if (remaining <= 0) {
        throw new BadRequestException(`"${cat.name}" is sold out`);
      }
      if (item.quantity > remaining) {
        throw new BadRequestException(
          `Only ${remaining} × "${cat.name}" left — reduce the quantity to continue`,
        );
      }
      const lineTotalPaise = cat.pricePaise * item.quantity;
      subtotalPaise += lineTotalPaise;
      lines.push({
        categoryId: cat.id,
        name: cat.name,
        description: cat.description,
        unitPricePaise: cat.pricePaise,
        quantity: item.quantity,
        admitCount: cat.admitCount,
        lineTotalPaise,
      });
    }
    return { lines, subtotalPaise };
  }

  private async evaluatePromo(
    promo: PromoCode,
    eventId: string,
    subtotalPaise: number,
    customerId: string | undefined,
    customerEmail: string | undefined,
  ): Promise<number> {
    const now = new Date();
    if (!promo.isActive) {
      throw new BadRequestException('This promo code is not active');
    }
    if (promo.validFrom && promo.validFrom > now) {
      throw new BadRequestException('This promo code is not valid yet');
    }
    if (promo.validUntil && promo.validUntil < now) {
      throw new BadRequestException('This promo code has expired');
    }
    if (promo.eventId && promo.eventId !== eventId) {
      throw new BadRequestException('This promo code does not apply to this event');
    }
    if (promo.minOrderPaise && subtotalPaise < promo.minOrderPaise) {
      throw new BadRequestException(
        `This promo code needs a minimum order of ₹${Math.round(promo.minOrderPaise / 100)}`,
      );
    }
    if (promo.maxUses && promo.usedCount >= promo.maxUses) {
      throw new BadRequestException('This promo code has reached its usage limit');
    }
    if (promo.maxUsesPerCustomer && (customerId || customerEmail)) {
      const identityClauses: Prisma.BookingWhereInput[] = [];
      if (customerId) identityClauses.push({ customerId });
      if (customerEmail) identityClauses.push({ customerEmail });
      const used = await this.prisma.booking.count({
        where: {
          promoCodeId: promo.id,
          status: { in: [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED] },
          OR: identityClauses,
        },
      });
      if (used >= promo.maxUsesPerCustomer) {
        throw new BadRequestException('You have already used this promo code');
      }
    }
    let discount =
      promo.discountType === DiscountType.PERCENT
        ? Math.floor((subtotalPaise * promo.discountValue) / 100)
        : Math.min(promo.discountValue, subtotalPaise);
    if (promo.discountType === DiscountType.PERCENT && promo.maxDiscountPaise) {
      discount = Math.min(discount, promo.maxDiscountPaise);
    }
    return Math.max(0, Math.min(discount, subtotalPaise));
  }

  private evaluateReferral(
    referral: Referral,
    customerId: string | undefined,
    subtotalPaise: number,
  ): number {
    if (!referral.isActive) {
      throw new BadRequestException('This referral code is not active');
    }
    if (customerId && referral.ownerId && referral.ownerId === customerId) {
      throw new BadRequestException("You can't use your own referral code");
    }
    const pct = Math.max(0, Math.min(100, referral.rewardPercent));
    return Math.floor((subtotalPaise * pct) / 100);
  }

  private async buildQuote(
    eventId: string,
    items: BookingItemDto[],
    customerId: string | undefined,
    customerEmail: string | undefined,
    promoCode?: string,
    referralCode?: string,
  ) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');
    this.assertEventOnSale(event);

    const categoryMap = await this.loadCategoriesForEvent(eventId, items);
    const { lines, subtotalPaise } = this.priceItems(categoryMap, items);

    let promo: {
      id: string;
      code: string;
      description: string | null;
      discountPaise: number;
    } | null = null;
    if (promoCode) {
      const record = await this.prisma.promoCode.findUnique({
        where: { code: promoCode.toUpperCase() },
      });
      if (!record) throw new BadRequestException('Invalid promo code');
      const discountPaise = await this.evaluatePromo(
        record,
        eventId,
        subtotalPaise,
        customerId,
        customerEmail,
      );
      promo = {
        id: record.id,
        code: record.code,
        description: record.description,
        discountPaise,
      };
    }

    let referral: {
      id: string;
      code: string;
      rewardPercent: number;
      discountPaise: number;
    } | null = null;
    if (referralCode) {
      const record = await this.prisma.referral.findUnique({
        where: { code: referralCode.toUpperCase() },
      });
      if (!record) throw new BadRequestException('Invalid referral code');
      const discountPaise = this.evaluateReferral(record, customerId, subtotalPaise);
      referral = {
        id: record.id,
        code: record.code,
        rewardPercent: record.rewardPercent,
        discountPaise,
      };
    }

    const discountPaise = Math.min(
      subtotalPaise,
      (promo?.discountPaise ?? 0) + (referral?.discountPaise ?? 0),
    );
    const totalPaise = subtotalPaise - discountPaise;
    if (totalPaise > 0 && totalPaise < 100) {
      throw new BadRequestException(
        'The discounted total is below the ₹1 online payment minimum. Remove a discount code and try again.',
      );
    }
    return {
      event,
      categoryMap,
      lines,
      subtotalPaise,
      promo,
      referral,
      discountPaise,
      totalPaise,
    };
  }

  /* ------------------------------ public API ------------------------------ */

  async quote(user: AuthUser | undefined, dto: QuoteBookingDto) {
    const promoCode = dto.promoCode?.trim().toUpperCase() || undefined;
    const referralCode = dto.referralCode?.trim().toUpperCase() || undefined;
    const q = await this.buildQuote(
      dto.eventId,
      dto.items,
      user?.id,
      user?.email,
      promoCode,
      referralCode,
    );
    return {
      eventId: q.event.id,
      event: { id: q.event.id, title: q.event.title, slug: q.event.slug },
      items: q.lines.map((l) => ({
        categoryId: l.categoryId,
        name: l.name,
        description: l.description,
        unitPricePaise: l.unitPricePaise,
        quantity: l.quantity,
        admitCount: l.admitCount,
        lineTotalPaise: l.lineTotalPaise,
      })),
      subtotalPaise: q.subtotalPaise,
      discountPaise: q.discountPaise,
      totalPaise: q.totalPaise,
      promo: q.promo
        ? {
            code: q.promo.code,
            description: q.promo.description,
            discountPaise: q.promo.discountPaise,
          }
        : null,
      referral: q.referral
        ? {
            code: q.referral.code,
            rewardPercent: q.referral.rewardPercent,
            discountPaise: q.referral.discountPaise,
          }
        : null,
    };
  }

  private paymentInit(payment: {
    provider: string;
    providerOrderId: string | null;
    amountPaise: number;
    currency: string;
  }) {
    return {
      provider: payment.provider,
      keyId: this.payments.publicKeyId,
      orderId: payment.providerOrderId,
      amountPaise: payment.amountPaise,
      currency: payment.currency,
      testBypass: this.payments.testBypassEnabled,
    };
  }

  async create(user: AuthUser | undefined, dto: CreateBookingDto, req?: Request) {
    const promoCode = dto.promoCode?.trim().toUpperCase() || undefined;
    const referralCode = dto.referralCode?.trim().toUpperCase() || undefined;

    await this.releaseExpiredBookings();

    if (dto.idempotencyKey) {
      const existing = await this.prisma.booking.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
        include: {
          items: true,
          payments: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (existing) {
        if (
          (user && existing.customerId !== user.id) ||
          (!user && existing.customerId !== null)
        ) {
          throw new ConflictException('This booking request has already been used');
        }
        const payment = existing.payments[0];
        if (
          existing.status === BookingStatus.PAYMENT_FAILED ||
          (existing.status === BookingStatus.PENDING_PAYMENT &&
            existing.totalPaise > 0 &&
            !payment?.providerOrderId)
        ) {
          // Prior attempt failed before a Razorpay order was created; release
          // the idempotency key so the retry creates a fresh order.
          await this.prisma.booking.update({
            where: { id: existing.id },
            data: { idempotencyKey: null },
          });
        } else {
          return {
            booking: {
              id: existing.id,
              bookingCode: existing.bookingCode,
              accessToken: existing.accessToken,
              status: existing.status,
              subtotalPaise: existing.subtotalPaise,
              discountPaise: existing.discountPaise,
              totalPaise: existing.totalPaise,
              eventId: existing.eventId,
              items: existing.items,
            },
            payment: payment ? this.paymentInit(payment) : null,
            reused: true,
          };
        }
      }
    }

    const promoCode_ = promoCode;
    const referralCode_ = referralCode;
    const quote = await this.buildQuote(
      dto.eventId,
      dto.items,
      user?.id,
      dto.customerEmail,
      promoCode_,
      referralCode_,
    );
    const { event, lines, subtotalPaise, discountPaise, totalPaise, promo, referral } =
      quote;
    const isFree = totalPaise === 0;
    const bookingCode = await this.uniqueBookingCode();

    const created = await this.prisma.$transaction(async (tx) => {
      if (promo) {
        const fresh = await tx.promoCode.findUnique({ where: { id: promo.id } });
        if (!fresh || !fresh.isActive) {
          throw new BadRequestException('This promo code is no longer available');
        }
        if (fresh.maxUses && fresh.usedCount >= fresh.maxUses) {
          throw new BadRequestException('This promo code has reached its usage limit');
        }
        if (fresh.maxUsesPerCustomer) {
          const identityClauses: Prisma.BookingWhereInput[] = [
            { customerEmail: dto.customerEmail },
          ];
          if (user?.id) identityClauses.push({ customerId: user.id });
          const used = await tx.booking.count({
            where: {
              promoCodeId: fresh.id,
              status: {
                in: [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED],
              },
              OR: identityClauses,
            },
          });
          if (used >= fresh.maxUsesPerCustomer) {
            throw new BadRequestException('You have already used this promo code');
          }
        }
      }

      // Reserve inventory atomically per category.
      for (const line of lines) {
        const cat = quote.categoryMap.get(line.categoryId);
        if (!cat) {
          throw new BadRequestException('Ticket category unavailable');
        }
        const reserved = await tx.ticketCategory.updateMany({
          where: {
            id: line.categoryId,
            eventId: event.id,
            isActive: true,
            soldCount: { lte: cat.capacity - line.quantity },
          },
          data: { soldCount: { increment: line.quantity } },
        });
        if (reserved.count !== 1) {
          throw new BadRequestException(
            `Not enough passes left for "${line.name}". Please refresh and try again.`,
          );
        }
      }

      const booking = await tx.booking.create({
        data: {
          bookingCode,
          accessToken: randomBytes(24).toString('hex'),
          idempotencyKey: dto.idempotencyKey ?? `auto-${randomUUID()}`,
          eventId: event.id,
          customerId: user?.id ?? null,
          customerName: dto.customerName,
          customerEmail: dto.customerEmail,
          customerPhone: dto.customerPhone,
          subtotalPaise,
          discountPaise,
          totalPaise,
          currency: 'INR',
          status: BookingStatus.PENDING_PAYMENT,
          promoCodeId: promo?.id ?? null,
          referralCode: referral?.code ?? null,
          notes: dto.notes || null,
          items: {
            create: lines.map((l) => ({
              ticketCategoryId: l.categoryId,
              categoryName: l.name,
              quantity: l.quantity,
              admitCount: l.admitCount,
              unitPricePaise: l.unitPricePaise,
              lineTotalPaise: l.lineTotalPaise,
            })),
          },
        },
        include: { items: true },
      });

      const payment = await tx.payment.create({
        data: isFree
          ? {
              bookingId: booking.id,
              provider: 'FREE',
              providerOrderId: `free_${bookingCode}`,
              providerPaymentId: `free_${bookingCode}`,
              amountPaise: 0,
              currency: 'INR',
              status: PaymentStatus.SUCCESS,
              method: 'free',
              verifiedAt: new Date(),
            }
          : {
              bookingId: booking.id,
              provider: 'RAZORPAY',
              providerOrderId: `pending_${randomUUID()}`,
              providerPaymentId: `pending_${randomUUID()}`,
              amountPaise: totalPaise,
              currency: 'INR',
              status: PaymentStatus.CREATED,
            },
      });

      if (isFree) {
        await this.finalizeConfirmation(tx, booking.id, { skipPaymentUpdate: true });
      }

      return { booking, payment };
    });

    if (isFree) {
      void this.mail.dispatchPendingEmailsForBooking(created.booking.id);
      this.audit.log({
        actorId: user?.id,
        actorRole: user?.role,
        action: 'booking.confirmed',
        entityType: 'Booking',
        entityId: created.booking.id,
        metadata: { bookingCode, totalPaise: 0, free: true },
        req,
      });
      return {
        booking: {
          id: created.booking.id,
          bookingCode,
          accessToken: created.booking.accessToken,
          status: BookingStatus.CONFIRMED,
          subtotalPaise,
          discountPaise,
          totalPaise,
          eventId: event.id,
          items: created.booking.items,
        },
        payment: this.paymentInit(created.payment),
        reused: false,
      };
    }

    let orderId: string;
    try {
      const order = await this.payments.createOrder({
        amountPaise: totalPaise,
        receipt: bookingCode,
        notes: { bookingId: created.booking.id, eventId: event.id, bookingCode },
      });
      orderId = order.id;
    } catch (err) {
      // Gateway order failed — release the held inventory immediately.
      await this.prisma.$transaction(async (tx) => {
        const fresh = await tx.booking.findUnique({
          where: { id: created.booking.id },
          include: { items: true },
        });
        if (fresh && fresh.status === BookingStatus.PENDING_PAYMENT) {
          await tx.booking.update({
            where: { id: fresh.id },
            data: { status: BookingStatus.PAYMENT_FAILED },
          });
          for (const item of fresh.items) {
            await tx.ticketCategory.updateMany({
              where: {
                id: item.ticketCategoryId,
                soldCount: { gte: item.quantity },
              },
              data: { soldCount: { decrement: item.quantity } },
            });
          }
          await tx.payment.update({
            where: { id: created.payment.id },
            data: {
              status: PaymentStatus.FAILED,
              failureReason: 'Could not create Razorpay order',
            },
          });
        }
      });
      throw err;
    }

    const payment = await this.prisma.payment.update({
      where: { id: created.payment.id },
      data: { providerOrderId: orderId },
    });

    this.audit.log({
      actorId: user?.id,
      actorRole: user?.role,
      action: 'booking.created',
      entityType: 'Booking',
      entityId: created.booking.id,
      metadata: { bookingCode, eventId: event.id, totalPaise, lines: lines.length },
      req,
    });

    return {
      booking: {
        id: created.booking.id,
        bookingCode,
        accessToken: created.booking.accessToken,
        status: BookingStatus.PENDING_PAYMENT,
        subtotalPaise,
        discountPaise,
        totalPaise,
        eventId: event.id,
        items: created.booking.items,
      },
      payment: this.paymentInit(payment),
      reused: false,
    };
  }

  /**
   * Marks a booking confirmed inside an ongoing transaction: creates the
   * per-attendee tickets, bumps promo/referral counters and queues the
   * confirmation notifications in the dev outbox.
   */
  private async finalizeConfirmation(
    tx: Prisma.TransactionClient,
    bookingId: string,
    options: {
      skipPaymentUpdate?: boolean;
      providerPaymentId?: string;
      providerSignature?: string | null;
      method?: string | null;
      rawPayload?: Prisma.InputJsonValue;
    } = {},
  ): Promise<{ confirmed: boolean }> {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: {
        items: true,
        event: true,
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status === BookingStatus.CONFIRMED) return { confirmed: false };
    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new BadRequestException('This booking can no longer be confirmed');
    }

    const now = new Date();
    const payment = booking.payments[0];

    if (!options.skipPaymentUpdate) {
      if (!payment) throw new BadRequestException('Payment record is missing');
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.SUCCESS,
          ...(options.providerPaymentId
            ? { providerPaymentId: options.providerPaymentId }
            : {}),
          providerSignature: options.providerSignature ?? null,
          ...(options.method ? { method: options.method } : {}),
          ...(options.rawPayload !== undefined
            ? { rawPayload: options.rawPayload }
            : {}),
          verifiedAt: now,
        },
      });
    }

    await tx.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.CONFIRMED, paidAt: now },
    });

    let seq = await nextTicketSequence(tx);
    let ticketsCount = 0;
    for (const item of booking.items) {
      const count = item.quantity * item.admitCount;
      for (let i = 1; i <= count; i++) {
        let created = false;
        for (let attempt = 0; attempt < 25; attempt++) {
          const qrToken = formatTicketCode(seq++);
          try {
            await tx.ticket.create({
              data: {
                bookingId: booking.id,
                bookingItemId: item.id,
                eventId: booking.eventId,
                ticketCategoryId: item.ticketCategoryId,
                qrToken,
                attendeeIndex: i,
                status: TicketStatus.ACTIVE,
              },
            });
            created = true;
            break;
          } catch (err) {
            if (
              err instanceof Prisma.PrismaClientKnownRequestError &&
              err.code === 'P2002'
            ) {
              continue;
            }
            throw err;
          }
        }
        if (!created) {
          throw new ConflictException('Could not allocate a unique ticket code; please retry.');
        }
        ticketsCount++;
      }
    }

    if (booking.promoCodeId) {
      await tx.promoCode.update({
        where: { id: booking.promoCodeId },
        data: { usedCount: { increment: 1 } },
      });
    }
    if (booking.referralCode) {
      await tx.referral.updateMany({
        where: { code: booking.referralCode },
        data: { usesCount: { increment: 1 } },
      });
    }

    await this.enqueueNotifications(tx, booking, booking.event, 'confirmed', ticketsCount);
    return { confirmed: true };
  }

  private async enqueueNotifications(
    tx: Prisma.TransactionClient,
    booking: {
      id: string;
      bookingCode: string;
      accessToken?: string;
      customerName: string;
      customerEmail: string;
      customerPhone: string;
    },
    event: { title: string; startsAt: Date; venueName: string; city: string },
    kind: 'confirmed' | 'refunded',
    ticketsCount = 0,
    refundAmountPaise = 0,
  ): Promise<void> {
    const when = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(event.startsAt);
    const webBase = (
      process.env.PUBLIC_WEB_URL?.trim() ||
      process.env.WEB_ORIGIN?.split(',')[0]?.trim() ||
      'http://localhost:5173'
    ).replace(/\/$/, '');
    const ticketLink =
      booking.accessToken
        ? `${webBase}/bookings/${booking.id}?token=${encodeURIComponent(booking.accessToken)}`
        : `${webBase}/account/bookings/${booking.id}`;
    const subject =
      kind === 'confirmed'
        ? `Your Spotlight tickets are confirmed — ${booking.bookingCode}`
        : `Refund processed for booking ${booking.bookingCode}`;
    const body =
      kind === 'confirmed'
        ? `Hi ${booking.customerName},\n\nYour booking ${booking.bookingCode} for ${event.title} on ${when} at ${event.venueName}, ${event.city} is confirmed.\n\n${ticketsCount} individual QR pass${ticketsCount === 1 ? ' is' : 'es are'} ready — show each QR once at the gate:\n${ticketLink}\n\nSee you there!\nSpotlight Production`
        : `Hi ${booking.customerName},\n\nA refund of ₹${(refundAmountPaise / 100).toFixed(2)} for booking ${booking.bookingCode} (${event.title}) has been processed. It should reflect in your account within 5–7 business days.\n\nSpotlight Production`;
    const html =
      kind === 'confirmed'
        ? renderBookingConfirmedHtml({
            customerName: booking.customerName,
            bookingCode: booking.bookingCode,
            eventTitle: event.title,
            when,
            venueName: event.venueName,
            city: event.city,
            ticketsCount,
            ticketLink,
          })
        : renderBookingRefundedHtml({
            customerName: booking.customerName,
            bookingCode: booking.bookingCode,
            eventTitle: event.title,
            refundAmountINR: (refundAmountPaise / 100).toFixed(2),
          });
    const recipients: Array<{ channel: NotificationChannel; recipient: string }> = [
      { channel: NotificationChannel.EMAIL, recipient: booking.customerEmail },
    ];
    if (booking.customerPhone) {
      recipients.push({
        channel: NotificationChannel.WHATSAPP,
        recipient: booking.customerPhone,
      });
    }
    const now = new Date();
    for (const row of recipients) {
      const useSmtp = row.channel === NotificationChannel.EMAIL && this.mail.isConfigured;
      await tx.notification.create({
        data: {
          channel: row.channel,
          recipient: row.recipient,
          subject,
          body,
          template: kind === 'confirmed' ? 'booking_confirmed' : 'booking_refunded',
          bookingId: booking.id,
          status: useSmtp ? NotificationStatus.QUEUED : NotificationStatus.SENT,
          providerMessageId: useSmtp
            ? null
            : `dev-outbox-${row.channel.toLowerCase()}-${randomBytes(6).toString('hex')}`,
          metadata: row.channel === NotificationChannel.EMAIL ? { html } : undefined,
          sentAt: useSmtp ? null : now,
        },
      });
    }
  }

  /* --------------------------- payment lifecycle --------------------------- */

  async verifyPayment(
    user: AuthUser | undefined,
    bookingId: string,
    dto: VerifyPaymentDto,
    req?: Request,
    accessToken?: string,
  ) {
    await this.releaseIfExpired(bookingId);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payments: { orderBy: { createdAt: 'desc' } } },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertOwnerOrAdmin(booking, user, accessToken);

    if (
      booking.status === BookingStatus.CONFIRMED ||
      booking.status === BookingStatus.REFUNDED
    ) {
      return this.getOne(user, bookingId, accessToken);
    }
    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new BadRequestException('This booking can no longer be paid');
    }

    const payment = booking.payments.find(
      (p) => p.providerOrderId === dto.razorpayOrderId,
    );
    if (!payment) {
      throw new BadRequestException('Payment order does not match this booking');
    }
    if (
      payment.status === PaymentStatus.SUCCESS &&
      payment.providerPaymentId === dto.razorpayPaymentId
    ) {
      return this.getOne(user, bookingId);
    }

    if (
      !this.payments.verifyPaymentSignature(
        dto.razorpayOrderId,
        dto.razorpayPaymentId,
        dto.razorpaySignature,
      )
    ) {
      this.audit.log({
        actorId: user?.id,
        actorRole: user?.role,
        action: 'payment.verification_failed',
        entityType: 'Booking',
        entityId: bookingId,
        metadata: { orderId: dto.razorpayOrderId },
        req,
      });
      throw new BadRequestException(
        'Payment verification failed. If money was deducted, it will be refunded automatically.',
      );
    }

    const result = await this.prisma.$transaction((tx) =>
      this.finalizeConfirmation(tx, bookingId, {
        providerPaymentId: dto.razorpayPaymentId,
        providerSignature: dto.razorpaySignature,
      }),
    );
    if (result.confirmed) {
      void this.mail.dispatchPendingEmailsForBooking(bookingId);
      this.audit.log({
        actorId: user?.id,
        actorRole: user?.role,
        action: 'booking.confirmed',
        entityType: 'Booking',
        entityId: bookingId,
        metadata: {
          bookingCode: booking.bookingCode,
          totalPaise: booking.totalPaise,
          paymentId: dto.razorpayPaymentId,
        },
        req,
      });
    }
    return this.getOne(user, bookingId, accessToken);
  }

  /**
   * Handles Razorpay redirect callback (`POST /api/bookings/:id/payment/callback`).
   * Verifies the HMAC signature, confirms the booking idempotently, triggers
   * the SMTP confirmation email, and returns the URL to 302-redirect to.
   */
  async handlePaymentCallback(
    bookingId: string,
    queryToken: string | undefined,
    body: {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    },
    req?: Request,
  ): Promise<string> {
    const webBase = (
      process.env.PUBLIC_WEB_URL?.trim() ||
      process.env.WEB_ORIGIN?.split(',')[0]?.trim() ||
      'http://localhost:5173'
    ).replace(/\/$/, '');
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payments: { orderBy: { createdAt: 'desc' } } },
    });
    if (!booking) return `${webBase}/?payment_error=not_found`;

    const token = queryToken || booking.accessToken;
    const tokenParam = `token=${encodeURIComponent(token)}`;
    const successUrl = `${webBase}/bookings/${booking.id}?${tokenParam}&paid=1`;
    const failureUrl = `${webBase}/bookings/${booking.id}?${tokenParam}&payment_error=1`;

    if (
      booking.status === BookingStatus.CONFIRMED ||
      booking.status === BookingStatus.REFUNDED
    ) {
      return successUrl;
    }

    const orderId = body?.razorpay_order_id?.trim() ?? '';
    const paymentId = body?.razorpay_payment_id?.trim() ?? '';
    const signature = body?.razorpay_signature?.trim() ?? '';
    if (!orderId || !paymentId || !signature) {
      return failureUrl;
    }

    const payment = booking.payments.find((p) => p.providerOrderId === orderId);
    if (!payment) return failureUrl;

    if (!this.payments.verifyPaymentSignature(orderId, paymentId, signature)) {
      this.audit.log({
        action: 'payment.verification_failed',
        entityType: 'Booking',
        entityId: bookingId,
        metadata: { orderId, source: 'razorpay_callback' },
        req,
      });
      return failureUrl;
    }

    const result = await this.prisma.$transaction((tx) =>
      this.finalizeConfirmation(tx, bookingId, {
        providerPaymentId: paymentId,
        providerSignature: signature,
        rawPayload: {
          orderId,
          paymentId,
          source: 'razorpay_callback',
        },
      }),
    );
    if (result.confirmed) {
      void this.mail.dispatchPendingEmailsForBooking(bookingId);
      this.audit.log({
        action: 'booking.confirmed',
        entityType: 'Booking',
        entityId: bookingId,
        metadata: {
          bookingCode: booking.bookingCode,
          totalPaise: booking.totalPaise,
          paymentId,
          source: 'razorpay_callback',
        },
        req,
      });
    }
    return successUrl;
  }

  /** Dev/test-only: marks the pending payment as successful without Razorpay. */
  async simulatePayment(
    user: AuthUser | undefined,
    bookingId: string,
    req?: Request,
    accessToken?: string,
  ) {
    if (!this.payments.testBypassEnabled) {
      throw new ForbiddenException('Test payment bypass is disabled on this server');
    }
    await this.releaseIfExpired(bookingId);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertOwnerOrAdmin(booking, user, accessToken);
    if (booking.status === BookingStatus.CONFIRMED) {
      return this.getOne(user, bookingId, accessToken);
    }
    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new BadRequestException('This booking can no longer be paid');
    }

    const simPaymentId = `pay_sim_${randomBytes(10).toString('hex')}`;
    const result = await this.prisma.$transaction((tx) =>
      this.finalizeConfirmation(tx, bookingId, {
        providerPaymentId: simPaymentId,
        method: 'test',
        rawPayload: { simulated: true },
      }),
    );
    if (result.confirmed) {
      void this.mail.dispatchPendingEmailsForBooking(bookingId);
      this.audit.log({
        actorId: user?.id,
        actorRole: user?.role,
        action: 'booking.confirmed',
        entityType: 'Booking',
        entityId: bookingId,
        metadata: {
          bookingCode: booking.bookingCode,
          totalPaise: booking.totalPaise,
          simulated: true,
        },
        req,
      });
    }
    return this.getOne(user, bookingId, accessToken);
  }

  /* ------------------------------ expiry/cancel ------------------------------ */

  async releaseExpiredBookings(): Promise<number> {
    const cutoff = new Date(Date.now() - PENDING_HOLD_MINUTES * 60_000);
    const stale = await this.prisma.booking.findMany({
      where: { status: BookingStatus.PENDING_PAYMENT, createdAt: { lt: cutoff } },
      select: { id: true },
      take: 100,
    });
    let released = 0;
    for (const booking of stale) {
      try {
        const changed = await this.prisma.$transaction(async (tx) => {
          const fresh = await tx.booking.findUnique({
            where: { id: booking.id },
            include: { items: true },
          });
          if (!fresh || fresh.status !== BookingStatus.PENDING_PAYMENT) return false;
          if (fresh.createdAt.getTime() > cutoff.getTime()) return false;
          await tx.booking.update({
            where: { id: fresh.id },
            data: { status: BookingStatus.EXPIRED },
          });
          for (const item of fresh.items) {
            await tx.ticketCategory.updateMany({
              where: {
                id: item.ticketCategoryId,
                soldCount: { gte: item.quantity },
              },
              data: { soldCount: { decrement: item.quantity } },
            });
          }
          await tx.payment.updateMany({
            where: {
              bookingId: fresh.id,
              status: { in: [PaymentStatus.CREATED, PaymentStatus.PENDING] },
            },
            data: {
              status: PaymentStatus.FAILED,
              failureReason: 'Payment window expired',
            },
          });
          return true;
        });
        if (changed) released++;
      } catch {
        // Another request may have finalised this booking concurrently.
      }
    }
    return released;
  }

  private async releaseIfExpired(bookingId: string): Promise<void> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { status: true, createdAt: true },
    });
    if (!booking || booking.status !== BookingStatus.PENDING_PAYMENT) return;
    const cutoff = Date.now() - PENDING_HOLD_MINUTES * 60_000;
    if (booking.createdAt.getTime() > cutoff) return;
    await this.releaseExpiredBookings();
  }

  async cancel(
    user: AuthUser,
    bookingId: string,
    req?: Request,
  ) {
    await this.releaseIfExpired(bookingId);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { event: true, items: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    const isEmailOwner =
      Boolean(user.email) &&
      booking.customerEmail.toLowerCase() === user.email.toLowerCase();
    if (
      user.role !== Role.ADMIN &&
      booking.customerId !== user.id &&
      !isEmailOwner
    ) {
      throw new ForbiddenException('You do not have access to this booking');
    }

    if (
      booking.status === BookingStatus.PENDING_PAYMENT ||
      booking.status === BookingStatus.PAYMENT_FAILED
    ) {
      await this.prisma.$transaction(async (tx) => {
        const fresh = await tx.booking.findUnique({
          where: { id: bookingId },
          include: { items: true },
        });
        if (
          !fresh ||
          (fresh.status !== BookingStatus.PENDING_PAYMENT &&
            fresh.status !== BookingStatus.PAYMENT_FAILED)
        ) {
          throw new BadRequestException('Booking status changed — please refresh');
        }
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: BookingStatus.CANCELLED, cancelledAt: new Date() },
        });
        for (const item of fresh.items) {
          await tx.ticketCategory.updateMany({
            where: {
              id: item.ticketCategoryId,
              soldCount: { gte: item.quantity },
            },
            data: { soldCount: { decrement: item.quantity } },
          });
        }
        await tx.payment.updateMany({
          where: {
            bookingId,
            status: { in: [PaymentStatus.CREATED, PaymentStatus.PENDING] },
          },
          data: {
            status: PaymentStatus.FAILED,
            failureReason: 'Booking cancelled before payment',
          },
        });
      });
      this.audit.log({
        actorId: user?.id,
        actorRole: user?.role,
        action: 'booking.cancelled',
        entityType: 'Booking',
        entityId: bookingId,
        metadata: { bookingCode: booking.bookingCode },
        req,
      });
      return this.getOne(user, bookingId);
    }

    if (booking.status === BookingStatus.CONFIRMED) {
      if (booking.event.startsAt.getTime() <= Date.now()) {
        throw new BadRequestException(
          'This event has already started, so tickets can no longer be cancelled online.',
        );
      }
      return this.refundBookingInternal(
        bookingId,
        'Cancelled by customer',
        user,
        req,
      );
    }

    throw new BadRequestException(
      'This booking cannot be cancelled in its current state',
    );
  }

  async refund(
    admin: AuthUser,
    bookingId: string,
    dto: RefundBookingDto,
    req?: Request,
  ) {
    await this.releaseIfExpired(bookingId);
    return this.refundBookingInternal(
      bookingId,
      dto.reason?.trim() || 'Refunded by admin',
      admin,
      req,
    );
  }

  private async refundBookingInternal(
    bookingId: string,
    reason: string,
    actor: AuthUser | undefined,
    req?: Request,
    accessToken?: string,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: true,
        items: true,
        tickets: true,
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('Only confirmed bookings can be refunded');
    }
    if (booking.tickets.some((t) => t.status === TicketStatus.USED)) {
      throw new BadRequestException(
        'Some tickets have already been scanned at the gate, so this booking cannot be refunded',
      );
    }
    const payment = booking.payments.find(
      (p) => p.status === PaymentStatus.SUCCESS,
    );
    if (!payment) {
      throw new BadRequestException('No captured payment was found for this booking');
    }

    const providerPaymentId = payment.providerPaymentId ?? '';
    const localGateway =
      payment.provider === 'FREE' ||
      payment.amountPaise === 0 ||
      providerPaymentId.startsWith('pay_sim_') ||
      providerPaymentId.startsWith(PAYMENT_PLACEHOLDER_PREFIX);

    let providerRefundId: string;
    let refundState: RefundStatus = RefundStatus.PROCESSED;
    let processedAt: Date | null = new Date();

    if (localGateway) {
      providerRefundId = `rfnd_local_${randomBytes(8).toString('hex')}`;
    } else {
      try {
        const refund = await this.payments.refundPayment(
          providerPaymentId,
          payment.amountPaise,
          { bookingCode: booking.bookingCode, reason },
        );
        providerRefundId = refund.id;
        if (refund.status !== 'processed') {
          refundState = RefundStatus.PENDING;
          processedAt = null;
        }
      } catch (err) {
        await this.prisma.refund.create({
          data: {
            paymentId: payment.id,
            bookingId: booking.id,
            amountPaise: payment.amountPaise,
            reason,
            status: RefundStatus.FAILED,
          },
        });
        this.audit.log({
          actorId: actor?.id,
          actorRole: actor?.role,
          action: 'booking.refund_failed',
          entityType: 'Booking',
          entityId: booking.id,
          metadata: { bookingCode: booking.bookingCode },
          req,
        });
        throw err;
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const fresh = await tx.booking.findUnique({
        where: { id: booking.id },
        include: { items: true, event: true },
      });
      if (!fresh || fresh.status !== BookingStatus.CONFIRMED) {
        throw new BadRequestException(
          'Booking status changed; the refund was not recorded',
        );
      }
      const now = new Date();
      await tx.refund.create({
        data: {
          paymentId: payment.id,
          bookingId: booking.id,
          amountPaise: payment.amountPaise,
          reason,
          providerRefundId,
          status: refundState,
          processedAt,
        },
      });
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.REFUNDED, refundedAt: now },
      });
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.REFUNDED },
      });
      await tx.ticket.updateMany({
        where: { bookingId: booking.id, status: TicketStatus.ACTIVE },
        data: { status: TicketStatus.REFUNDED },
      });
      for (const item of fresh.items) {
        await tx.ticketCategory.updateMany({
          where: { id: item.ticketCategoryId, soldCount: { gte: item.quantity } },
          data: { soldCount: { decrement: item.quantity } },
        });
      }
      await this.enqueueNotifications(
        tx,
        fresh,
        fresh.event,
        'refunded',
        0,
        payment.amountPaise,
      );
    });

    void this.mail.dispatchPendingEmailsForBooking(booking.id);
    this.audit.log({
      actorId: actor?.id,
      actorRole: actor?.role,
      action: 'booking.refunded',
      entityType: 'Booking',
      entityId: booking.id,
      metadata: {
        bookingCode: booking.bookingCode,
        amountPaise: payment.amountPaise,
        reason,
        localGateway,
      },
      req,
    });
    return this.getOne(actor, booking.id, accessToken);
  }

  /* -------------------------------- queries -------------------------------- */

  async getMine(user: AuthUser) {
    await this.releaseExpiredBookings();
    const bookings = await this.prisma.booking.findMany({
      where: {
        OR: [{ customerId: user.id }, { customerEmail: user.email }],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        event: {
          select: {
            id: true,
            slug: true,
            title: true,
            startsAt: true,
            venueName: true,
            city: true,
          },
        },
        items: true,
        tickets: { select: { id: true, status: true } },
        payments: {
          orderBy: { createdAt: 'desc' },
          select: { status: true, method: true, amountPaise: true },
        },
      },
    });
    return bookings.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      status: b.status,
      subtotalPaise: b.subtotalPaise,
      discountPaise: b.discountPaise,
      totalPaise: b.totalPaise,
      createdAt: b.createdAt,
      paidAt: b.paidAt,
      cancelledAt: b.cancelledAt,
      refundedAt: b.refundedAt,
      event: b.event,
      items: b.items.map((i) => ({
        id: i.id,
        categoryName: i.categoryName,
        quantity: i.quantity,
        admitCount: i.admitCount,
        lineTotalPaise: i.lineTotalPaise,
      })),
      ticketsCount: b.tickets.length,
      ticketsUsed: b.tickets.filter((t) => t.status === TicketStatus.USED).length,
      paymentMethod: b.payments[0]?.method ?? null,
      paymentStatus: b.payments[0]?.status ?? null,
    }));
  }

  async getOne(user: AuthUser | undefined, bookingId: string, accessToken?: string) {
    await this.releaseIfExpired(bookingId);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: {
          select: {
            id: true,
            slug: true,
            title: true,
            startsAt: true,
            endsAt: true,
            doorsOpenAt: true,
            venueName: true,
            venueAddress: true,
            city: true,
            status: true,
            bannerUrl: true,
          },
        },
        items: { orderBy: { createdAt: 'asc' } },
        tickets: {
          orderBy: [{ createdAt: 'asc' }, { attendeeIndex: 'asc' }],
          include: {
            ticketCategory: { select: { name: true, admitCount: true } },
            scannedGate: { select: { name: true } },
            scannedBy: { select: { name: true } },
          },
        },
        payments: { orderBy: { createdAt: 'desc' } },
        refunds: { orderBy: { createdAt: 'desc' } },
        notifications: { orderBy: { createdAt: 'desc' } },
        promoCode: { select: { code: true } },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertOwnerOrAdmin(booking, user, accessToken);

    return {
      id: booking.id,
      bookingCode: booking.bookingCode,
      ...(user?.role === Role.ADMIN ? { accessToken: booking.accessToken } : {}),
      status: booking.status,
      subtotalPaise: booking.subtotalPaise,
      discountPaise: booking.discountPaise,
      totalPaise: booking.totalPaise,
      currency: booking.currency,
      promoCode: booking.promoCode?.code ?? null,
      referralCode: booking.referralCode,
      notes: booking.notes,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
      paidAt: booking.paidAt,
      cancelledAt: booking.cancelledAt,
      refundedAt: booking.refundedAt,
      customerId: booking.customerId,
      customer: {
        name: booking.customerName,
        email: booking.customerEmail,
        phone: booking.customerPhone,
      },
      event: booking.event,
      items: booking.items.map((i) => ({
        id: i.id,
        ticketCategoryId: i.ticketCategoryId,
        categoryName: i.categoryName,
        quantity: i.quantity,
        admitCount: i.admitCount,
        unitPricePaise: i.unitPricePaise,
        lineTotalPaise: i.lineTotalPaise,
      })),
      tickets: booking.tickets.map((t) => ({
        id: t.id,
        qrToken: t.qrToken,
        qrUrl: buildTicketQrUrl(t.qrToken),
        attendeeIndex: t.attendeeIndex,
        attendeeName: t.attendeeName,
        status: t.status,
        categoryName: t.ticketCategory.name,
        admitCount: t.ticketCategory.admitCount,
        scannedAt: t.scannedAt,
        scannedGate: t.scannedGate?.name ?? null,
        scannedBy: t.scannedBy?.name ?? null,
        createdAt: t.createdAt,
      })),
      payments: booking.payments.map((p) => ({
        id: p.id,
        provider: p.provider,
        status: p.status,
        amountPaise: p.amountPaise,
        currency: p.currency,
        method: p.method,
        providerOrderId: p.providerOrderId,
        providerPaymentId: p.providerPaymentId,
        failureReason: p.failureReason,
        verifiedAt: p.verifiedAt,
        createdAt: p.createdAt,
      })),
      refunds: booking.refunds.map((r) => ({
        id: r.id,
        amountPaise: r.amountPaise,
        reason: r.reason,
        status: r.status,
        providerRefundId: r.providerRefundId,
        processedAt: r.processedAt,
        createdAt: r.createdAt,
      })),
      notifications: booking.notifications.map((n) => ({
        id: n.id,
        channel: n.channel,
        recipient: n.recipient,
        subject: n.subject,
        body: n.body,
        status: n.status,
        sentAt: n.sentAt,
        createdAt: n.createdAt,
      })),
    };
  }

  async adminList(query: AdminListBookingsQueryDto) {
    await this.releaseExpiredBookings();
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 25, 100);
    const where: Prisma.BookingWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.eventId) where.eventId = query.eventId;
    if (query.search) {
      const q = query.search.trim();
      where.OR = [
        { bookingCode: { contains: q.toUpperCase() } },
        { customerEmail: { contains: q.toLowerCase() } },
        { customerName: { contains: q } },
        { customerPhone: { contains: q } },
      ];
    }

    const [total, bookings] = await Promise.all([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          event: { select: { id: true, title: true, slug: true, startsAt: true } },
          items: { select: { categoryName: true, quantity: true, admitCount: true } },
          tickets: { select: { status: true } },
        },
      }),
    ]);

    return {
      items: bookings.map((b) => ({
        id: b.id,
        bookingCode: b.bookingCode,
        status: b.status,
        customerName: b.customerName,
        customerEmail: b.customerEmail,
        customerPhone: b.customerPhone,
        subtotalPaise: b.subtotalPaise,
        discountPaise: b.discountPaise,
        totalPaise: b.totalPaise,
        createdAt: b.createdAt,
        paidAt: b.paidAt,
        event: b.event,
        items: b.items,
        ticketsCount: b.tickets.length,
        ticketsUsed: b.tickets.filter((t) => t.status === TicketStatus.USED).length,
      })),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getTicketPdf(
    user: AuthUser | undefined,
    bookingId: string,
    accessToken?: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: true,
        tickets: {
          orderBy: [{ createdAt: 'asc' }, { attendeeIndex: 'asc' }],
          include: { ticketCategory: { select: { name: true, admitCount: true } } },
        },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertOwnerOrAdmin(booking, user, accessToken);
    if (
      (booking.status !== BookingStatus.CONFIRMED &&
        booking.status !== BookingStatus.REFUNDED) ||
      booking.tickets.length === 0
    ) {
      throw new BadRequestException(
        'Tickets are available once the booking is confirmed',
      );
    }
    const buffer = await buildTicketsPdf(
      { bookingCode: booking.bookingCode, customerName: booking.customerName },
      {
        title: booking.event.title,
        startsAt: booking.event.startsAt,
        venueName: booking.event.venueName,
        venueAddress: booking.event.venueAddress,
        city: booking.event.city,
      },
      booking.tickets.map((t) => ({
        qrToken: t.qrToken,
        qrUrl: buildTicketQrUrl(t.qrToken),
        attendeeIndex: t.attendeeIndex,
        categoryName: t.ticketCategory.name,
        admitCount: t.ticketCategory.admitCount,
      })),
    );
    const firstCode = booking.tickets[0]?.qrToken;
    const lastCode = booking.tickets[booking.tickets.length - 1]?.qrToken;
    const filename =
      booking.tickets.length === 1 && firstCode
        ? `spotlight-ticket-${firstCode}.pdf`
        : firstCode && lastCode
          ? `spotlight-tickets-${firstCode}-${lastCode}.pdf`
          : `spotlight-tickets-${booking.bookingCode}.pdf`;
    return { buffer, filename };
  }

  /* -------------------------- admin manual bookings -------------------------- */

  async adminCreate(
    admin: AuthUser,
    dto: AdminCreateBookingDto,
    req?: Request,
  ) {
    const quote = await this.buildQuote(
      dto.eventId,
      dto.items,
      undefined,
      dto.customerEmail,
      dto.promoCode,
      dto.referralCode,
    );
    const { event, categoryMap, lines, subtotalPaise, promo, referral, discountPaise, totalPaise } =
      quote;

    const bookingCode = this.makeBookingCode();
    const accessToken = randomBytes(24).toString('hex');
    const isFree = totalPaise === 0;
    const shouldMarkPaid = dto.markAsPaid !== false || isFree;
    const paymentMode = dto.paymentMode ?? 'CASH';
    const providerPaymentId = `offline_${bookingCode}_${randomBytes(3).toString('hex')}`;

    const bookingId = await this.prisma.$transaction(async (tx) => {
      // Reserve inventory atomically per category.
      for (const line of lines) {
        const cat = categoryMap.get(line.categoryId);
        if (!cat) {
          throw new BadRequestException('Ticket category unavailable');
        }
        const reserved = await tx.ticketCategory.updateMany({
          where: {
            id: line.categoryId,
            eventId: event.id,
            isActive: true,
            soldCount: { lte: cat.capacity - line.quantity },
          },
          data: { soldCount: { increment: line.quantity } },
        });
        if (reserved.count !== 1) {
          throw new BadRequestException(
            `Not enough passes left for "${line.name}". Please refresh and try again.`,
          );
        }
      }

      const booking = await tx.booking.create({
        data: {
          bookingCode,
          accessToken,
          idempotencyKey: dto.idempotencyKey ?? `admin-${randomUUID()}`,
          eventId: event.id,
          customerId: null,
          customerName: dto.customerName,
          customerEmail: dto.customerEmail,
          customerPhone: dto.customerPhone,
          notes: dto.notes || null,
          subtotalPaise,
          discountPaise,
          totalPaise,
          currency: 'INR',
          promoCodeId: promo?.id ?? null,
          referralCode: referral?.code ?? null,
          status: BookingStatus.PENDING_PAYMENT,
          items: {
            create: lines.map((line) => ({
              ticketCategoryId: line.categoryId,
              categoryName: line.name,
              unitPricePaise: line.unitPricePaise,
              quantity: line.quantity,
              admitCount: line.admitCount,
              lineTotalPaise: line.lineTotalPaise,
            })),
          },
        },
      });

      await tx.payment.create({
        data: {
          bookingId: booking.id,
          provider: isFree ? 'FREE' : 'OFFLINE',
          providerOrderId: `${PAYMENT_PLACEHOLDER_PREFIX}${randomUUID()}`,
          providerPaymentId: `${PAYMENT_PLACEHOLDER_PREFIX}${randomUUID()}`,
          status: PaymentStatus.CREATED,
          amountPaise: totalPaise,
          currency: 'INR',
          method: shouldMarkPaid ? (isFree ? 'free' : paymentMode) : null,
        },
      });

      if (shouldMarkPaid) {
        await this.finalizeConfirmation(tx, booking.id, {
          providerPaymentId: isFree ? `free_${bookingCode}` : providerPaymentId,
          method: isFree ? 'free' : paymentMode,
          rawPayload: {
            source: 'admin_manual',
            recordedBy: admin.email,
            paymentMode,
            reference: dto.paymentReference ?? null,
          },
        });
      }

      return booking.id;
    });

    if (shouldMarkPaid) {
      void this.mail.dispatchPendingEmailsForBooking(bookingId);
    }

    this.audit.log({
      actorId: admin.id,
      actorRole: admin.role,
      action: 'booking.admin_created',
      entityType: 'Booking',
      entityId: bookingId,
      metadata: {
        bookingCode,
        eventId: event.id,
        totalPaise,
        markAsPaid: shouldMarkPaid,
        paymentMode: shouldMarkPaid ? paymentMode : null,
        paymentReference: dto.paymentReference ?? null,
      },
      req,
    });

    return this.getOne(admin, bookingId);
  }

  async adminMarkPaid(
    admin: AuthUser,
    id: string,
    dto: AdminMarkPaidDto,
    req?: Request,
  ) {
    const existing = await this.prisma.booking.findUnique({
      where: { id },
      include: { payments: { orderBy: { createdAt: 'desc' } } },
    });
    if (!existing) throw new NotFoundException('Booking not found');
    if (existing.status === BookingStatus.CONFIRMED) {
      return this.getOne(admin, id);
    }
    if (existing.status !== BookingStatus.PENDING_PAYMENT) {
      throw new BadRequestException(
        `Cannot mark a ${existing.status.toLowerCase()} booking as paid`,
      );
    }

    const providerPaymentId = `offline_${existing.bookingCode}_${randomBytes(3).toString('hex')}`;

    await this.prisma.$transaction(async (tx) => {
      if (existing.payments.length === 0) {
        await tx.payment.create({
          data: {
            bookingId: existing.id,
            provider: 'OFFLINE',
            providerOrderId: `${PAYMENT_PLACEHOLDER_PREFIX}${randomUUID()}`,
            providerPaymentId: `${PAYMENT_PLACEHOLDER_PREFIX}${randomUUID()}`,
            status: PaymentStatus.CREATED,
            amountPaise: existing.totalPaise,
            currency: 'INR',
            method: dto.paymentMode,
          },
        });
      } else {
        await tx.payment.update({
          where: { id: existing.payments[0].id },
          data: {
            provider: 'OFFLINE',
            method: dto.paymentMode,
          },
        });
      }

      await this.finalizeConfirmation(tx, existing.id, {
        providerPaymentId,
        method: dto.paymentMode,
        rawPayload: {
          source: 'admin_mark_paid',
          recordedBy: admin.email,
          paymentMode: dto.paymentMode,
          reference: dto.paymentReference ?? null,
        },
      });
    });

    void this.mail.dispatchPendingEmailsForBooking(existing.id);

    this.audit.log({
      actorId: admin.id,
      actorRole: admin.role,
      action: 'booking.marked_paid',
      entityType: 'Booking',
      entityId: existing.id,
      metadata: {
        bookingCode: existing.bookingCode,
        paymentMode: dto.paymentMode,
        paymentReference: dto.paymentReference ?? null,
      },
      req,
    });

    return this.getOne(admin, id);
  }

  /* ------------------------------- webhooks ------------------------------- */

  async handleRazorpayWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<{ received: boolean }> {
    if (!this.payments.webhookConfigured) {
      throw new BadRequestException('Razorpay webhook secret is not configured');
    }
    if (!rawBody || !this.payments.verifyWebhookSignature(rawBody, signature)) {
      throw new BadRequestException('Invalid webhook signature');
    }
    let payload: {
      event?: string;
      payload?: {
        payment?: { entity?: Record<string, unknown> };
        refund?: { entity?: Record<string, unknown> };
      };
    };
    try {
      payload = JSON.parse(rawBody.toString('utf8')) as typeof payload;
    } catch {
      throw new BadRequestException('Invalid webhook payload');
    }

    const eventType = payload.event ?? '';
    if (eventType === 'payment.captured') {
      const entity = payload.payload?.payment?.entity ?? {};
      const orderId = typeof entity.order_id === 'string' ? entity.order_id : '';
      const paymentId = typeof entity.id === 'string' ? entity.id : '';
      if (!orderId || !paymentId) return { received: true };
      const payment = await this.prisma.payment.findUnique({
        where: { providerOrderId: orderId },
        include: { booking: { select: { id: true, status: true, bookingCode: true } } },
      });
      if (!payment) return { received: true };
      if (payment.amountPaise !== entity.amount) {
        this.audit.log({
          action: 'payment.webhook_amount_mismatch',
          entityType: 'Payment',
          entityId: payment.id,
          metadata: {
            orderId,
            expected: payment.amountPaise,
            received: typeof entity.amount === 'number' ? entity.amount : -1,
          },
        });
        return { received: true };
      }
      if (payment.booking.status === BookingStatus.PENDING_PAYMENT) {
        const method = typeof entity.method === 'string' ? entity.method : null;
        await this.prisma.$transaction((tx) =>
          this.finalizeConfirmation(tx, payment.bookingId, {
            providerPaymentId: paymentId,
            method,
            rawPayload: payload as Prisma.InputJsonValue,
          }),
        );
        void this.mail.dispatchPendingEmailsForBooking(payment.bookingId);
        this.audit.log({
          action: 'booking.confirmed',
          entityType: 'Booking',
          entityId: payment.bookingId,
          metadata: {
            bookingCode: payment.booking.bookingCode,
            source: 'razorpay_webhook',
            paymentId,
          },
        });
      }
      return { received: true };
    }

    if (eventType === 'payment.failed') {
      const entity = payload.payload?.payment?.entity ?? {};
      const orderId = typeof entity.order_id === 'string' ? entity.order_id : '';
      if (orderId) {
        const reason =
          typeof entity.error_description === 'string'
            ? entity.error_description
            : 'Payment failed at gateway';
        await this.prisma.payment.updateMany({
          where: {
            providerOrderId: orderId,
            status: { in: [PaymentStatus.CREATED, PaymentStatus.PENDING] },
          },
          data: { failureReason: reason.slice(0, 200) },
        });
      }
      return { received: true };
    }

    if (eventType === 'refund.processed') {
      const entity = payload.payload?.refund?.entity ?? {};
      const refundId = typeof entity.id === 'string' ? entity.id : '';
      if (refundId) {
        await this.prisma.refund.updateMany({
          where: { providerRefundId: refundId, status: RefundStatus.PENDING },
          data: { status: RefundStatus.PROCESSED, processedAt: new Date() },
        });
      }
      return { received: true };
    }

    return { received: true };
  }
}
