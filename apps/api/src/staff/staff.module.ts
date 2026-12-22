import { Module } from '@nestjs/common';
import { AdminStaffController, StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

@Module({
  controllers: [AdminStaffController, StaffController],
  providers: [StaffService],
})
export class StaffModule {}
