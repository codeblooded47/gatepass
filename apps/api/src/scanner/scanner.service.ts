import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventStatus, Role, ScanResult, TicketStatus } from '@prisma/client';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.module.js';
import type { AuthUser } from '../auth/types.js';
import { parseScannedToken, verifyTicketSignature } from '../common/ticket-code.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ScanDto } from './dto/scan.dto.js';

@Injectable()
export class ScannerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Gates the signed-in user may scan at (assignments for staff, live gates for admins). */
  async gatesFor(user: AuthUser) {
    if (user.role === Role.ADMIN) {
      const gates = await this.prisma.gate.findMany({
        where: { isActive: true, event: { status: EventStatus.PUBLISHED } },
        orderBy: [{ event: { startsAt: 'asc' } }, { name: 'asc' }],
        include: {
          event: {
            select: {
              id: true,
              title: true,
              slug: true,
              startsAt: true,
              venueName: true,
              city: true,
              status: true,
            },
          },
        },
      });
      return gates.map((g) => ({
        id: g.id,
        name: g.name,
        eventId: g.eventId,
        event: g.event,
        isAdminOverride: true,
      }));
    }

    const assignments = await this.prisma.staffAssignment.findMany({
      where: {
        staffId: user.id,
        isActive: true,
        gate: { isActive: true },
        event: { status: { not: EventStatus.DEACTIVATED } },
      },
      include: {
        gate: { select: { id: true, name: true, isActive: true } },
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            startsAt: true,
            venueName: true,
            city: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return assignments.map((a) => ({
      id: a.gate.id,
      name: a.gate.name,
      eventId: a.eventId,
      event: a.event,
      assignmentId: a.id,
      isAdminOverride: false,
    }));
  }

  async scan(user: AuthUser, dto: ScanDto, req?: Request) {
    const gate = await this.prisma.gate.findUnique({
      where: { id: dto.gateId },
      include: {
        event: {
          select: { id: true, status: true, title: true, startsAt: true, venueName: true },
        },
      },
    });
    if (!gate) throw new NotFoundException('Gate not found');
    if (!gate.isActive) throw new BadRequestException('This gate is disabled');

    if (user.role !== Role.ADMIN) {
      const assignment = await this.prisma.staffAssignment.findFirst({
        where: {
          staffId: user.id,
          gateId: gate.id,
          eventId: gate.eventId,
          isActive: true,
        },
        select: { id: true },
      });
      if (!assignment) {
        throw new ForbiddenException('You are not assigned to this gate');
      }
    }

    const parsed = parseScannedToken(dto.token);
    const token = parsed.token;
    const now = new Date();
    const signatureInvalid =
      parsed.isPrefixedCode &&
      parsed.sig !== null &&
      !verifyTicketSignature(token, parsed.sig);

    const ticket =
      !token || signatureInvalid
        ? null
        : await this.prisma.ticket.findUnique({
            where: { qrToken: token },
            include: {
              booking: { select: { id: true, bookingCode: true, status: true, customerName: true } },
              event: { select: { id: true, title: true, status: true } },
              ticketCategory: { select: { name: true, admitCount: true } },
              scannedGate: { select: { name: true } },
            },
          });

    let result: ScanResult = ScanResult.INVALID;
    let message = signatureInvalid
      ? 'Invalid or forged QR signature'
      : parsed.isPrefixedCode
        ? `Ticket ${token} has not been purchased yet`
        : 'This pass code is not recognised';
    let previouslyScannedAt: Date | null = null;
    let previouslyScannedGate: string | null = null;

    if (ticket) {
      if (ticket.eventId !== gate.eventId) {
        result = ScanResult.INVALID;
        message = `Wrong event — this pass is for "${ticket.event.title}"`;
      } else if (ticket.event.status !== EventStatus.PUBLISHED) {
        result = ScanResult.INVALID;
        message = 'This event is not active';
      } else {
        switch (ticket.status) {
          case TicketStatus.PENDING_PAYMENT:
            result = ScanResult.PAYMENT_PENDING;
            message = 'Payment for this booking is still pending';
            break;
          case TicketStatus.CANCELLED:
            result = ScanResult.CANCELLED;
            message = 'This ticket was cancelled';
            break;
          case TicketStatus.REFUNDED:
            result = ScanResult.REFUNDED;
            message = 'This ticket was refunded';
            break;
          case TicketStatus.INVALID:
            result = ScanResult.INVALID;
            message = 'This ticket is no longer valid';
            break;
          case TicketStatus.USED:
            result = ScanResult.ALREADY_USED;
            previouslyScannedAt = ticket.scannedAt;
            previouslyScannedGate = ticket.scannedGate?.name ?? null;
            message = 'This ticket has already been scanned';
            break;
          case TicketStatus.ACTIVE: {
            // Atomic single-use claim: only one request can flip ACTIVE -> USED.
            const claimed = await this.prisma.ticket.updateMany({
              where: { id: ticket.id, status: TicketStatus.ACTIVE },
              data: {
                status: TicketStatus.USED,
                scannedAt: now,
                scannedById: user.id,
                scannedGateId: gate.id,
              },
            });
            if (claimed.count === 1) {
              result = ScanResult.VALID;
              message = 'Valid pass — welcome in!';
            } else {
              const again = await this.prisma.ticket.findUnique({
                where: { id: ticket.id },
                select: {
                  scannedAt: true,
                  scannedGate: { select: { name: true } },
                },
              });
              result = ScanResult.ALREADY_USED;
              previouslyScannedAt = again?.scannedAt ?? null;
              previouslyScannedGate = again?.scannedGate?.name ?? null;
              message = 'This ticket has already been scanned';
            }
            break;
          }
        }
      }
    }

    await this.prisma.scanLog.create({
      data: {
        ticketId: ticket?.id ?? null,
        bookingId: ticket?.bookingId ?? null,
        eventId: gate.eventId,
        gateId: gate.id,
        staffId: user.id,
        scannedToken: token.slice(0, 200),
        result,
        message,
        deviceInfo: dto.deviceInfo ?? null,
      },
    });

    if (result === ScanResult.VALID && ticket) {
      this.audit.log({
        actorId: user.id,
        actorRole: user.role,
        action: 'ticket.scanned',
        entityType: 'Ticket',
        entityId: ticket.id,
        metadata: {
          bookingCode: ticket.booking.bookingCode,
          gate: gate.name,
          category: ticket.ticketCategory.name,
        },
        req,
      });
    }

    return {
      result,
      message,
      scannedAt: result === ScanResult.VALID ? now.toISOString() : null,
      previouslyScannedAt: previouslyScannedAt?.toISOString() ?? null,
      previouslyScannedGate,
      gate: { id: gate.id, name: gate.name },
      event: { id: gate.event.id, title: gate.event.title },
      ticket: ticket
        ? {
            id: ticket.id,
            attendeeIndex: ticket.attendeeIndex,
            attendeeName: ticket.attendeeName,
            categoryName: ticket.ticketCategory.name,
            admitCount: ticket.ticketCategory.admitCount,
          }
        : null,
      booking: ticket
        ? {
            id: ticket.bookingId,
            bookingCode: ticket.booking.bookingCode,
            customerName: ticket.booking.customerName,
          }
        : null,
    };
  }

  async recentScans(user: AuthUser, limit: number) {
    const logs = await this.prisma.scanLog.findMany({
      where: { staffId: user.id },
      orderBy: { scannedAt: 'desc' },
      take: Math.min(limit, 50),
      include: {
        gate: { select: { name: true } },
        event: { select: { title: true } },
        ticket: {
          select: {
            attendeeIndex: true,
            ticketCategory: { select: { name: true } },
          },
        },
        booking: { select: { bookingCode: true, customerName: true } },
      },
    });
    return logs.map((l) => ({
      id: l.id,
      result: l.result,
      message: l.message,
      scannedAt: l.scannedAt,
      gateName: l.gate.name,
      eventTitle: l.event.title,
      categoryName: l.ticket?.ticketCategory.name ?? null,
      attendeeIndex: l.ticket?.attendeeIndex ?? null,
      bookingCode: l.booking?.bookingCode ?? null,
      customerName: l.booking?.customerName ?? null,
    }));
  }
}
