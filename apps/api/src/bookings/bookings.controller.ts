import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { MongoIdPipe } from '../common/pipes/mongo-id.pipe.js';
import type { AuthUser } from '../auth/types.js';
import { BookingsService } from './bookings.service.js';
import {
  AdminCreateBookingDto,
  AdminListBookingsQueryDto,
  AdminMarkPaidDto,
  CreateBookingDto,
  QuoteBookingDto,
  RefundBookingDto,
  VerifyPaymentDto,
} from './dto/booking.dto.js';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Public()
  @Get('config')
  config() {
    return this.bookings.getConfig();
  }

  @Public()
  @Post('quote')
  quote(@CurrentUser() user: AuthUser | undefined, @Body() dto: QuoteBookingDto) {
    return this.bookings.quote(user, dto);
  }

  @Public()
  @Post()
  create(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: CreateBookingDto,
    @Req() req: Request,
  ) {
    return this.bookings.create(user, dto, req);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.bookings.getMine(user);
  }

  @Public()
  @Get(':id')
  get(
    @CurrentUser() user: AuthUser | undefined,
    @Param('id', MongoIdPipe) id: string,
    @Query('token') queryToken: string | undefined,
    @Headers('x-booking-token') headerToken: string | undefined,
  ) {
    return this.bookings.getOne(user, id, queryToken ?? headerToken);
  }

  @Public()
  @Post(':id/payment/verify')
  verify(
    @CurrentUser() user: AuthUser | undefined,
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: VerifyPaymentDto,
    @Headers('x-booking-token') headerToken: string | undefined,
    @Req() req: Request,
  ) {
    return this.bookings.verifyPayment(user, id, dto, req, headerToken);
  }

  /**
   * Razorpay redirect callback (`callback_url` + `redirect: true`).
   * Razorpay POSTs application/x-www-form-urlencoded fields here after
   * PhonePe/GPay/Card/Netbanking finishes — even if a mobile browser reloaded.
   */
  @Public()
  @Post(':id/payment/callback')
  async paymentCallback(
    @Param('id', MongoIdPipe) id: string,
    @Query('token') queryToken: string | undefined,
    @Body()
    body: {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const redirectUrl = await this.bookings.handlePaymentCallback(
      id,
      queryToken,
      body,
      req,
    );
    res.redirect(302, redirectUrl);
  }

  @Public()
  @Post(':id/payment/simulate')
  simulate(
    @CurrentUser() user: AuthUser | undefined,
    @Param('id', MongoIdPipe) id: string,
    @Headers('x-booking-token') headerToken: string | undefined,
    @Req() req: Request,
  ) {
    return this.bookings.simulatePayment(user, id, req, headerToken);
  }

  @Post(':id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', MongoIdPipe) id: string,
    @Req() req: Request,
  ) {
    return this.bookings.cancel(user, id, req);
  }

  @Public()
  @Get(':id/tickets.pdf')
  async ticketsPdf(
    @CurrentUser() user: AuthUser | undefined,
    @Param('id', MongoIdPipe) id: string,
    @Query('token') queryToken: string | undefined,
    @Headers('x-booking-token') headerToken: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.bookings.getTicketPdf(
      user,
      id,
      queryToken ?? headerToken,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(buffer);
  }
}

@Roles(Role.ADMIN)
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  list(@Query() query: AdminListBookingsQueryDto) {
    return this.bookings.adminList(query);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: AdminCreateBookingDto,
    @Req() req: Request,
  ) {
    return this.bookings.adminCreate(user, dto, req);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', MongoIdPipe) id: string) {
    return this.bookings.getOne(user, id);
  }

  @Post(':id/mark-paid')
  markPaid(
    @CurrentUser() user: AuthUser,
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: AdminMarkPaidDto,
    @Req() req: Request,
  ) {
    return this.bookings.adminMarkPaid(user, id, dto, req);
  }

  @Post(':id/refund')
  refund(
    @CurrentUser() user: AuthUser,
    @Param('id', MongoIdPipe) id: string,
    @Body() dto: RefundBookingDto,
    @Req() req: Request,
  ) {
    return this.bookings.refund(user, id, dto, req);
  }
}

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly bookings: BookingsService) {}

  @Public()
  @Post('razorpay')
  @HttpCode(200)
  razorpay(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-razorpay-signature') signature: string | undefined,
  ) {
    return this.bookings.handleRazorpayWebhook(req.rawBody, signature);
  }
}
