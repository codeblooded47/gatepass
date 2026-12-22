import { Module } from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import {
  AdminBookingsController,
  BookingsController,
  WebhooksController,
} from './bookings.controller.js';

@Module({
  controllers: [BookingsController, AdminBookingsController, WebhooksController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
