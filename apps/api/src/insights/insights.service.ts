import { Injectable } from '@nestjs/common';
import {
  BookingStatus,
  EventStatus,
  RefundStatus,
  TicketStatus,
} from '@prisma/client';
import { BookingsService } from '../bookings/bookings.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
  ) {}

  async dashboard() {
    await this.bookings.releaseExpiredBookings();
    const [events, bookings, refunds, tickets, staff, promos, recentActivity] =
      await Promise.all([
        this.prisma.event.findMany({
          orderBy: { startsAt: 'asc' },
          select: {
            id: true,
            title: true,
            slug: true,
            status: true,
            startsAt: true,
            venueName: true,
            city: true,
            _count: { select: { bookings: true, tickets: true } },
          },
        }),
        this.prisma.booking.findMany({
          select: {
            id: true,
            bookingCode: true,
            status: true,
            customerName: true,
            totalPaise: true,
            discountPaise: true,
            createdAt: true,
            event: { select: { id: true, title: true, slug: true } },
            _count: { select: { tickets: true } },
          },
        }),
        this.prisma.refund.findMany({
          where: { status: RefundStatus.PROCESSED },
          select: { amountPaise: true },
        }),
        this.prisma.ticket.findMany({ select: { status: true } }),
        this.prisma.user.findMany({
          where: { role: 'STAFF' },
          select: {
            id: true,
            isActive: true,
            staffAssignments: { select: { id: true, isActive: true } },
          },
        }),
        this.prisma.promoCode.findMany({
          select: { id: true, isActive: true, usedCount: true, validUntil: true },
        }),
        this.prisma.activityLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 6,
          include: {
            actor: { select: { name: true, email: true, role: true } },
          },
        }),
      ]);

    const now = Date.now();
    const eventCounts = {
      total: events.length,
      published: events.filter((e) => e.status === EventStatus.PUBLISHED).length,
      draft: events.filter((e) => e.status === EventStatus.DRAFT).length,
      deactivated: events.filter((e) => e.status === EventStatus.DEACTIVATED).length,
    };
    const bookingCounts = {
      total: bookings.length,
      confirmed: bookings.filter((b) => b.status === BookingStatus.CONFIRMED).length,
      pending: bookings.filter((b) => b.status === BookingStatus.PENDING_PAYMENT).length,
      paymentFailed: bookings.filter((b) => b.status === BookingStatus.PAYMENT_FAILED).length,
      cancelled: bookings.filter((b) => b.status === BookingStatus.CANCELLED).length,
      refunded: bookings.filter((b) => b.status === BookingStatus.REFUNDED).length,
      expired: bookings.filter((b) => b.status === BookingStatus.EXPIRED).length,
    };
    const confirmedRevenuePaise = bookings
      .filter((b) => b.status === BookingStatus.CONFIRMED)
      .reduce((sum, b) => sum + b.totalPaise, 0);
    const refundedPaise = refunds.reduce((sum, r) => sum + r.amountPaise, 0);
    const discountsPaise = bookings
      .filter(
        (b) =>
          b.status === BookingStatus.CONFIRMED || b.status === BookingStatus.REFUNDED,
      )
      .reduce((sum, b) => sum + b.discountPaise, 0);

    const ticketActive = tickets.filter((t) => t.status === TicketStatus.ACTIVE).length;
    const ticketUsed = tickets.filter((t) => t.status === TicketStatus.USED).length;
    const scannable = ticketActive + ticketUsed;

    const activePromos = promos.filter(
      (p) => p.isActive && !(p.validUntil && p.validUntil.getTime() < now),
    ).length;

    const upcomingEvents = events
      .filter((e) => e.status !== EventStatus.DEACTIVATED)
      .slice(0, 5)
      .map((e) => ({
        id: e.id,
        title: e.title,
        slug: e.slug,
        status: e.status,
        startsAt: e.startsAt,
        venueName: e.venueName,
        city: e.city,
        bookingsCount: e._count.bookings,
        ticketsCount: e._count.tickets,
      }));

    const recentBookings = [...bookings]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 6)
      .map((b) => ({
        id: b.id,
        bookingCode: b.bookingCode,
        status: b.status,
        customerName: b.customerName,
        totalPaise: b.totalPaise,
        ticketsCount: b._count.tickets,
        createdAt: b.createdAt,
        eventTitle: b.event.title,
      }));

    return {
      events: { ...eventCounts, upcoming: upcomingEvents },
      bookings: bookingCounts,
      revenue: {
        confirmedRevenuePaise,
        refundedPaise,
        collectedPaise: confirmedRevenuePaise + refundedPaise,
        discountsPaise,
      },
      tickets: {
        total: tickets.length,
        active: ticketActive,
        used: ticketUsed,
        refunded: tickets.filter((t) => t.status === TicketStatus.REFUNDED).length,
        cancelled: tickets.filter((t) => t.status === TicketStatus.CANCELLED).length,
        checkInPercent: scannable > 0 ? Math.round((ticketUsed / scannable) * 100) : 0,
      },
      staff: {
        total: staff.length,
        active: staff.filter((s) => s.isActive).length,
        assignments: staff.reduce(
          (sum, s) => sum + s.staffAssignments.filter((a) => a.isActive).length,
          0,
        ),
      },
      promos: {
        total: promos.length,
        active: activePromos,
        redemptions: promos.reduce((sum, p) => sum + p.usedCount, 0),
      },
      recentBookings,
      recentActivity: recentActivity.map((l) => ({
        id: l.id,
        action: l.action,
        actorRole: l.actorRole,
        createdAt: l.createdAt,
        actor: l.actor ? { name: l.actor.name, role: l.actor.role } : null,
      })),
    };
  }

  async finance() {
    await this.bookings.releaseExpiredBookings();
    const [events, bookings, tickets, payments, refunds] = await Promise.all([
      this.prisma.event.findMany({
        orderBy: { startsAt: 'asc' },
        select: { id: true, title: true, slug: true, status: true, startsAt: true },
      }),
      this.prisma.booking.findMany({
        select: {
          id: true,
          status: true,
          totalPaise: true,
          discountPaise: true,
          eventId: true,
        },
      }),
      this.prisma.ticket.findMany({ select: { eventId: true, status: true } }),
      this.prisma.payment.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          booking: {
            select: {
              bookingCode: true,
              customerName: true,
              event: { select: { title: true } },
            },
          },
        },
      }),
      this.prisma.refund.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          booking: {
            select: {
              bookingCode: true,
              customerName: true,
              eventId: true,
            },
          },
        },
      }),
    ]);

    const processedRefunds = refunds.filter((r) => r.status === RefundStatus.PROCESSED);
    const confirmedBookings = bookings.filter(
      (b) => b.status === BookingStatus.CONFIRMED,
    );
    const confirmedRevenuePaise = confirmedBookings.reduce(
      (sum, b) => sum + b.totalPaise,
      0,
    );
    const refundedPaise = processedRefunds.reduce((sum, r) => sum + r.amountPaise, 0);
    const discountsPaise = bookings
      .filter(
        (b) =>
          b.status === BookingStatus.CONFIRMED || b.status === BookingStatus.REFUNDED,
      )
      .reduce((sum, b) => sum + b.discountPaise, 0);

    const byEvent = events
      .map((event) => {
        const eventBookings = confirmedBookings.filter((b) => b.eventId === event.id);
        const eventTickets = tickets.filter(
          (t) =>
            t.eventId === event.id &&
            (t.status === TicketStatus.ACTIVE || t.status === TicketStatus.USED),
        );
        const eventRefunds = processedRefunds.filter(
          (r) => r.booking.eventId === event.id,
        );
        return {
          eventId: event.id,
          title: event.title,
          slug: event.slug,
          status: event.status,
          startsAt: event.startsAt,
          confirmedBookings: eventBookings.length,
          ticketsSold: eventTickets.length,
          revenuePaise: eventBookings.reduce((sum, b) => sum + b.totalPaise, 0),
          refundedPaise: eventRefunds.reduce((sum, r) => sum + r.amountPaise, 0),
          discountsPaise: eventBookings.reduce((sum, b) => sum + b.discountPaise, 0),
        };
      })
      .sort((a, b) => b.revenuePaise - a.revenuePaise);

    return {
      summary: {
        confirmedRevenuePaise,
        refundedPaise,
        collectedPaise: confirmedRevenuePaise + refundedPaise,
        discountsPaise,
        confirmedBookings: confirmedBookings.length,
        pendingBookings: bookings.filter(
          (b) => b.status === BookingStatus.PENDING_PAYMENT,
        ).length,
        cancelledBookings: bookings.filter(
          (b) =>
            b.status === BookingStatus.CANCELLED ||
            b.status === BookingStatus.EXPIRED ||
            b.status === BookingStatus.PAYMENT_FAILED,
        ).length,
        refundedBookings: bookings.filter((b) => b.status === BookingStatus.REFUNDED).length,
        ticketsSold: tickets.filter(
          (t) =>
            t.status === TicketStatus.ACTIVE || t.status === TicketStatus.USED,
        ).length,
        ticketsUsed: tickets.filter((t) => t.status === TicketStatus.USED).length,
      },
      byEvent,
      recentTransactions: payments.map((p) => ({
        id: p.id,
        providerPaymentId: p.providerPaymentId,
        providerOrderId: p.providerOrderId,
        amountPaise: p.amountPaise,
        currency: p.currency,
        status: p.status,
        method: p.method,
        failureReason: p.failureReason,
        createdAt: p.createdAt,
        verifiedAt: p.verifiedAt,
        bookingCode: p.booking.bookingCode,
        customerName: p.booking.customerName,
        eventTitle: p.booking.event.title,
      })),
      refunds: refunds.map((r) => ({
        id: r.id,
        amountPaise: r.amountPaise,
        status: r.status,
        reason: r.reason,
        providerRefundId: r.providerRefundId,
        processedAt: r.processedAt,
        createdAt: r.createdAt,
        bookingCode: r.booking.bookingCode,
        customerName: r.booking.customerName,
      })),
    };
  }

  async live(eventId?: string) {
    await this.bookings.releaseExpiredBookings();
    const events = await this.prisma.event.findMany({
      where: { status: EventStatus.PUBLISHED },
      orderBy: { startsAt: 'asc' },
      select: {
        id: true,
        title: true,
        slug: true,
        startsAt: true,
        venueName: true,
        city: true,
        status: true,
      },
    });

    let selected = eventId
      ? await this.prisma.event.findFirst({
          where: { id: eventId, status: EventStatus.PUBLISHED },
          select: {
            id: true,
            title: true,
            slug: true,
            startsAt: true,
            venueName: true,
            city: true,
            status: true,
          },
        })
      : (events.find((e) => e.startsAt.getTime() >= Date.now()) ?? events[0] ?? null);

    if (eventId && !selected) selected = null;
    if (!selected) {
      return {
        events,
        selectedEvent: null,
        stats: null,
        gates: [],
        recentScans: [],
      };
    }

    const [gates, tickets, logs, confirmedBookings] = await Promise.all([
      this.prisma.gate.findMany({
        where: { eventId: selected.id },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, isActive: true },
      }),
      this.prisma.ticket.findMany({
        where: { eventId: selected.id },
        select: { status: true },
      }),
      this.prisma.scanLog.findMany({
        where: { eventId: selected.id },
        orderBy: { scannedAt: 'desc' },
        include: {
          gate: { select: { name: true } },
          staff: { select: { name: true } },
          ticket: {
            select: {
              attendeeIndex: true,
              ticketCategory: { select: { name: true } },
            },
          },
          booking: { select: { bookingCode: true, customerName: true } },
        },
      }),
      this.prisma.booking.count({
        where: { eventId: selected.id, status: BookingStatus.CONFIRMED },
      }),
    ]);

    const checkedIn = tickets.filter((t) => t.status === TicketStatus.USED).length;
    const active = tickets.filter((t) => t.status === TicketStatus.ACTIVE).length;
    const scannable = checkedIn + active;

    return {
      events,
      selectedEvent: selected,
      stats: {
        ticketsTotal: tickets.length,
        checkedIn,
        active,
        refunded: tickets.filter((t) => t.status === TicketStatus.REFUNDED).length,
        cancelled: tickets.filter((t) => t.status === TicketStatus.CANCELLED).length,
        checkInPercent: scannable > 0 ? Math.round((checkedIn / scannable) * 100) : 0,
        confirmedBookings,
      },
      gates: gates.map((gate) => {
        const gateLogs = logs.filter((l) => l.gateId === gate.id);
        const validLogs = gateLogs.filter((l) => l.result === 'VALID');
        return {
          id: gate.id,
          name: gate.name,
          isActive: gate.isActive,
          validScans: validLogs.length,
          totalAttempts: gateLogs.length,
          lastScanAt: gateLogs[0]?.scannedAt ?? null,
        };
      }),
      recentScans: logs.slice(0, 40).map((l) => ({
        id: l.id,
        result: l.result,
        message: l.message,
        scannedAt: l.scannedAt,
        gateName: l.gate.name,
        staffName: l.staff.name,
        bookingCode: l.booking?.bookingCode ?? null,
        customerName: l.booking?.customerName ?? null,
        categoryName: l.ticket?.ticketCategory.name ?? null,
        attendeeIndex: l.ticket?.attendeeIndex ?? null,
      })),
    };
  }
}
