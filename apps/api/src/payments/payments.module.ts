import { Controller, Get, Global, Module } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator.js';
import { PaymentsService } from './payments.service.js';

@Roles(Role.ADMIN)
@Controller('admin/payments')
class PaymentsDiagController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('diag')
  async diag() {
    const fetchIp = async (url: string) => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
        return await res.text();
      } catch (e) {
        return `ERR: ${(e as Error).message}`;
      }
    };
    const [ipv4, ipv6, defaultIp] = await Promise.all([
      fetchIp('https://api4.ipify.org?format=json'),
      fetchIp('https://api6.ipify.org?format=json'),
      fetchIp('https://api64.ipify.org?format=json'),
    ]);
    let razorpay: unknown;
    try {
      razorpay = await this.payments.debugOrderProbe();
    } catch (e) {
      razorpay = { ok: false, message: (e as Error).message };
    }
    return {
      keyId: this.payments.publicKeyId,
      ipv4,
      ipv6,
      defaultIp,
      razorpay,
    };
  }
}

@Global()
@Module({
  controllers: [PaymentsDiagController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
