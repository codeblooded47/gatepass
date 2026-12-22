import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BookingStatus, Role } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import type { AuthUser } from '../auth/types.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ReferralsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private rewardPercent(): number {
    const raw = Number(this.config.get<string>('REFERRAL_REWARD_PERCENT') ?? '10');
    if (!Number.isFinite(raw)) return 10;
    return Math.max(0, Math.min(100, Math.round(raw)));
  }

  /** Returns the signed-in user's referral code, creating one on first request. */
  async getOrCreateMine(user: AuthUser) {
    let referral = await this.prisma.referral.findFirst({
      where: { ownerId: user.id },
    });
    if (!referral) {
      const base =
        (user.name.split(/\s+/)[0] || 'SPOT')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 6) || 'SPOT';
      let code = '';
      for (let i = 0; i < 6; i++) {
        const candidate = `${base}${randomBytes(2).toString('hex').toUpperCase()}`;
        const clash = await this.prisma.referral.findUnique({
          where: { code: candidate },
          select: { id: true },
        });
        if (!clash) {
          code = candidate;
          break;
        }
      }
      if (!code) code = `SPOT${randomBytes(4).toString('hex').toUpperCase()}`;
      try {
        referral = await this.prisma.referral.create({
          data: {
            code,
            ownerId: user.id,
            rewardPercent: this.rewardPercent(),
            isActive: true,
          },
        });
      } catch (err) {
        const existing = await this.prisma.referral.findFirst({
          where: { ownerId: user.id },
        });
        if (!existing) throw err;
        referral = existing;
      }
    }
    const confirmedBookings = await this.prisma.booking.count({
      where: { referralCode: referral.code, status: BookingStatus.CONFIRMED },
    });
    return {
      id: referral.id,
      code: referral.code,
      rewardPercent: referral.rewardPercent,
      usesCount: referral.usesCount,
      confirmedBookings,
      isActive: referral.isActive,
      createdAt: referral.createdAt,
    };
  }

  async adminList() {
    return this.prisma.referral.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        owner: { select: { id: true, name: true, email: true } },
      },
    });
  }
}

@Controller('referrals')
export class ReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.referrals.getOrCreateMine(user);
  }
}

@Roles(Role.ADMIN)
@Controller('admin/referrals')
export class AdminReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get()
  list() {
    return this.referrals.adminList();
  }
}

@Module({
  controllers: [ReferralsController, AdminReferralsController],
  providers: [ReferralsService],
  exports: [ReferralsService],
})
export class ReferralsModule {}
