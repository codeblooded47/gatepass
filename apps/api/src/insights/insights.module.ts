import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { InsightsController } from './insights.controller.js';
import { InsightsService } from './insights.service.js';

@Module({
  imports: [BookingsModule],
  controllers: [InsightsController],
  providers: [InsightsService],
})
export class InsightsModule {}
