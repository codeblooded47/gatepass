import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { resolve4 } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status?: string;
}

export interface RazorpayRefund {
  id: string;
  status: string;
  amount: number;
  payment_id?: string;
}

function safeEqualHex(expected: string, received: string): boolean {
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(received.trim(), 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function postJsonIpv4<T>(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs = 12_000,
): Promise<{ status: number; data: T | null }> {
  const parsed = new URL(url);
  // Resolve an explicit IPv4 A record because Bun's node:https ignores `family: 4`
  // and Razorpay's IP whitelist only supports IPv4.
  const ipv4Addresses = await resolve4(parsed.hostname);
  const targetIp = ipv4Addresses[0];
  if (!targetIp) {
    throw new Error(`No IPv4 address found for ${parsed.hostname}`);
  }
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      {
        hostname: targetIp,
        servername: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        headers: {
          ...headers,
          Host: parsed.hostname,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let data: T | null = null;
          try {
            data = JSON.parse(text) as T;
          } catch {
            data = null;
          }
          resolve({ status: res.statusCode ?? 0, data });
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('Razorpay request timed out')));
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

/**
 * Razorpay integration. Orders, checkout signature verification,
 * webhooks and refunds all hit the real Razorpay API using the configured
 * keys over IPv4. `PAYMENTS_TEST_BYPASS=true` additionally allows a local
 * "simulate payment" path for offline development and automated tests.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(private readonly config: ConfigService) {}

  private get keyId(): string {
    return (this.config.get<string>('RAZORPAY_KEY_ID') ?? '').trim();
  }

  private get keySecret(): string {
    return (this.config.get<string>('RAZORPAY_KEY_SECRET') ?? '').trim();
  }

  private get webhookSecret(): string {
    return (this.config.get<string>('RAZORPAY_WEBHOOK_SECRET') ?? '').trim();
  }

  get publicKeyId(): string | null {
    return this.keyId || null;
  }

  get isConfigured(): boolean {
    return this.keyId.length > 0 && this.keySecret.length > 0;
  }

  get testBypassEnabled(): boolean {
    return (
      this.config.get<string>('PAYMENTS_TEST_BYPASS') === 'true' &&
      this.isConfigured
    );
  }

  get webhookConfigured(): boolean {
    return this.webhookSecret.length > 0;
  }

  private authHeader(): string {
    return `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64')}`;
  }

  /** Admin-only diagnostic probe to inspect Razorpay HTTP status & error text. */
  async debugOrderProbe(): Promise<{ status: number; data: unknown }> {
    return postJsonIpv4(
      'https://api.razorpay.com/v1/orders',
      { Authorization: this.authHeader() },
      { amount: 100, currency: 'INR', receipt: `diag_${Date.now()}` },
    );
  }

  /** Creates a Razorpay order and returns the gateway order payload. */
  async createOrder(input: {
    amountPaise: number;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<RazorpayOrder> {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException(
        'Online payments are not configured on this server',
      );
    }
    try {
      const { status, data } = await postJsonIpv4<
        RazorpayOrder & { error?: { description?: string } }
      >(
        'https://api.razorpay.com/v1/orders',
        { Authorization: this.authHeader() },
        {
          amount: input.amountPaise,
          currency: 'INR',
          receipt: input.receipt.slice(0, 40),
          notes: input.notes ?? {},
        },
      );
      if (status < 200 || status >= 300 || !data?.id) {
        this.logger.warn(
          `Razorpay order failed (${status}): ${data?.error?.description ?? 'unknown error'}`,
        );
        throw new BadGatewayException(
          'Could not start the payment with Razorpay. Please try again.',
        );
      }
      return data;
    } catch (err) {
      if (err instanceof BadGatewayException) throw err;
      this.logger.warn(`Razorpay order request error: ${(err as Error).message}`);
      throw new BadGatewayException(
        'Could not reach the payment gateway. Please try again.',
      );
    }
  }

  /** Verifies the checkout callback signature: HMAC_SHA256(order_id|payment_id, key_secret). */
  verifyPaymentSignature(
    orderId: string,
    paymentId: string,
    signature: string,
  ): boolean {
    if (!this.isConfigured || !signature) return false;
    const expected = createHmac('sha256', this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    return safeEqualHex(expected, signature);
  }

  /** Verifies the X-Razorpay-Signature header against the raw webhook body. */
  verifyWebhookSignature(
    rawBody: Buffer | string,
    signature: string | undefined,
  ): boolean {
    if (!this.webhookSecret || !signature) return false;
    const expected = createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    return safeEqualHex(expected, signature);
  }

  /** Issues a full or partial refund for a captured payment. */
  async refundPayment(
    paymentId: string,
    amountPaise: number,
    notes?: Record<string, string>,
  ): Promise<RazorpayRefund> {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException(
        'Online payments are not configured on this server',
      );
    }
    try {
      const { status, data } = await postJsonIpv4<
        RazorpayRefund & { error?: { description?: string } }
      >(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
        { Authorization: this.authHeader() },
        {
          amount: amountPaise,
          speed: 'normal',
          notes: notes ?? {},
        },
      );
      if (status < 200 || status >= 300 || !data?.id) {
        this.logger.warn(
          `Razorpay refund failed (${status}): ${data?.error?.description ?? 'unknown error'}`,
        );
        throw new BadGatewayException(
          data?.error?.description
            ? `Refund failed: ${data.error.description}`
            : 'Could not process the refund with Razorpay.',
        );
      }
      return data;
    } catch (err) {
      if (err instanceof BadGatewayException) throw err;
      this.logger.warn(`Razorpay refund request error: ${(err as Error).message}`);
      throw new BadGatewayException(
        'Could not reach the payment gateway to process the refund.',
      );
    }
  }
}
