import { Module } from '@nestjs/common';
import { AdminEventsController } from './events-admin.controller.js';
import { EventsPublicController } from './events-public.controller.js';
import { EventsService } from './events.service.js';
import { AdminGatesController } from './gates.controller.js';
import { GatesService } from './gates.service.js';
import { AdminPromoCodesController } from './promo-codes.controller.js';
import { PromoCodesService } from './promo-codes.service.js';
import { AdminTicketCategoriesController } from './ticket-categories.controller.js';
import { TicketCategoriesService } from './ticket-categories.service.js';

@Module({
  controllers: [
    EventsPublicController,
    AdminEventsController,
    AdminTicketCategoriesController,
    AdminGatesController,
    AdminPromoCodesController,
  ],
  providers: [
    EventsService,
    TicketCategoriesService,
    GatesService,
    PromoCodesService,
  ],
  exports: [EventsService],
})
export class EventsModule {}
