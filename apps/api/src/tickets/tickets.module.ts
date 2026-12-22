import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Module,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import {
  buildTicketQrUrl,
  formatTicketCode,
  normalizeTicketCode,
  signTicketCode,
  verifyTicketSignature,
} from '../common/ticket-code.js';
import { PrismaService } from '../prisma/prisma.service.js';

class BatchQrDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999_999)
  from!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999_999)
  to!: number;
}

@Controller('tickets')
class PublicTicketsController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Public verification endpoint for pre-printed & purchased QR tags.
   * Never exposes buyer PII (email, phone, name, or bookingId).
   */
  @Public()
  @Get('verify/:code')
  async verify(@Param('code') rawCode: string, @Query('sig') sig?: string) {
    const code = normalizeTicketCode(rawCode);
    if (!code) {
      return {
        valid: false,
        authentic: false,
        code: rawCode.trim().toUpperCase(),
        status: 'INVALID_CODE',
        message: 'Unrecognised ticket code format.',
      };
    }

    if (!sig || !verifyTicketSignature(code, sig)) {
      return {
        valid: false,
        authentic: false,
        code,
        status: 'INVALID_SIGNATURE',
        message: 'This QR code signature is invalid or has been tampered with.',
      };
    }

    const ticket = await this.prisma.ticket.findUnique({
      where: { qrToken: code },
      select: {
        status: true,
        scannedAt: true,
        scannedGate: { select: { name: true } },
        ticketCategory: { select: { name: true, admitCount: true } },
        event: {
          select: {
            title: true,
            startsAt: true,
            venueName: true,
            city: true,
          },
        },
      },
    });

    if (!ticket) {
      return {
        valid: false,
        authentic: true,
        code,
        status: 'UNASSIGNED',
        message:
          'This is an authentic pre-printed tag, but it has not been purchased or activated yet.',
        event: null,
        category: null,
        scannedAt: null,
        scannedGate: null,
      };
    }

    const statusMessages: Record<string, string> = {
      ACTIVE: 'Valid pass — show this QR code at the gate for one-time entry.',
      USED: 'This pass has already been scanned and used for entry.',
      PENDING_PAYMENT: 'Payment for this pass is still pending.',
      CANCELLED: 'This pass has been cancelled.',
      REFUNDED: 'This pass has been refunded and is no longer valid.',
      INVALID: 'This pass is no longer valid.',
    };

    return {
      valid: ticket.status === 'ACTIVE',
      authentic: true,
      code,
      status: ticket.status,
      message: statusMessages[ticket.status] ?? 'Pass status updated.',
      event: ticket.event,
      category: ticket.ticketCategory,
      scannedAt: ticket.scannedAt,
      scannedGate: ticket.scannedGate?.name ?? null,
    };
  }
}

@Roles(Role.ADMIN)
@Controller('admin/tickets')
class AdminTicketsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('qr')
  async singleQr(@Query('code') rawCode?: string) {
    if (!rawCode) {
      throw new BadRequestException('Enter a ticket code such as SPTGCD01');
    }
    const code = normalizeTicketCode(rawCode);
    if (!code) {
      throw new BadRequestException(
        'Invalid code. Use format SPTGCD01 (or a number like 1 to 2000+).',
      );
    }

    const ticket = await this.prisma.ticket.findUnique({
      where: { qrToken: code },
      select: {
        id: true,
        status: true,
        scannedAt: true,
        scannedGate: { select: { name: true } },
        ticketCategory: { select: { name: true, admitCount: true } },
        booking: {
          select: {
            id: true,
            bookingCode: true,
            customerName: true,
            status: true,
          },
        },
        event: {
          select: { id: true, title: true, startsAt: true, venueName: true },
        },
      },
    });

    return {
      code,
      qrUrl: buildTicketQrUrl(code),
      signature: signTicketCode(code),
      assigned: ticket !== null,
      ticket,
    };
  }

  @Post('qr/batch')
  async batchQr(@Body() dto: BatchQrDto) {
    if (dto.to < dto.from) {
      throw new BadRequestException('"To" number must be greater than or equal to "From" number.');
    }
    const count = dto.to - dto.from + 1;
    if (count > 500) {
      throw new BadRequestException(
        'Generate up to 500 QR tags per batch (e.g. 1–500, 501–1000, 1001–1500, 1501–2000).',
      );
    }

    const codes: string[] = [];
    for (let n = dto.from; n <= dto.to; n++) {
      codes.push(formatTicketCode(n));
    }

    const existing = await this.prisma.ticket.findMany({
      where: { qrToken: { in: codes } },
      select: {
        qrToken: true,
        status: true,
        booking: { select: { bookingCode: true } },
      },
    });
    const byCode = new Map(existing.map((row) => [row.qrToken, row]));

    return {
      from: dto.from,
      to: dto.to,
      count,
      items: codes.map((code) => {
        const hit = byCode.get(code);
        return {
          code,
          qrUrl: buildTicketQrUrl(code),
          assigned: hit !== undefined,
          status: hit?.status ?? 'UNASSIGNED',
          bookingCode: hit?.booking.bookingCode ?? null,
        };
      }),
    };
  }
}

@Module({
  controllers: [PublicTicketsController, AdminTicketsController],
})
export class TicketsModule {}
