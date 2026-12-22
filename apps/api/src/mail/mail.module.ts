import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationStatus } from '@prisma/client';
import nodemailer, { type Transporter } from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private transporterKey = '';

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  get isConfigured(): boolean {
    return Boolean(
      this.config.get<string>('SMTP_HOST')?.trim() &&
        this.config.get<string>('SMTP_USER')?.trim() &&
        this.config.get<string>('SMTP_PASS')?.trim(),
    );
  }

  private get fromAddress(): string {
    return (
      this.config.get<string>('NOTIFY_FROM_EMAIL')?.trim() ||
      this.config.get<string>('SMTP_USER')?.trim() ||
      'tickets@example.com'
    );
  }

  private getTransporter(): Transporter | null {
    const host = this.config.get<string>('SMTP_HOST')?.trim();
    const user = this.config.get<string>('SMTP_USER')?.trim();
    const pass = this.config.get<string>('SMTP_PASS')?.trim();
    if (!host || !user || !pass) return null;

    const portRaw = Number(this.config.get<string>('SMTP_PORT') ?? '465');
    const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 465;
    const secureEnv = this.config.get<string>('SMTP_SECURE')?.trim().toLowerCase();
    const secure = secureEnv ? secureEnv === 'true' : port === 465;

    const key = `${host}:${port}:${secure}:${user}`;
    if (!this.transporter || this.transporterKey !== key) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });
      this.transporterKey = key;
    }
    return this.transporter;
  }

  async sendEmail(params: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<{ messageId: string }> {
    const transporter = this.getTransporter();
    if (!transporter) {
      throw new Error('SMTP is not configured');
    }
    const info = await transporter.sendMail({
      from: `"Spotlight Production" <${this.fromAddress}>`,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return { messageId: info.messageId || `smtp-${Date.now()}` };
  }

  /**
   * Sends a queued EMAIL Notification record over SMTP and updates its status
   * to SENT or FAILED. Never throws — safe to invoke fire-and-forget after a
   * booking transaction commits.
   */
  async dispatchNotification(notificationId: string, html?: string): Promise<void> {
    if (!this.isConfigured) return;
    try {
      const row = await this.prisma.notification.findUnique({
        where: { id: notificationId },
      });
      if (!row || row.channel !== 'EMAIL' || row.status === NotificationStatus.SENT) {
        return;
      }
      const meta =
        row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : null;
      const metaHtml = typeof meta?.html === 'string' ? meta.html : undefined;
      const result = await this.sendEmail({
        to: row.recipient,
        subject: row.subject || 'Spotlight Production Update',
        text: row.body,
        html: html ?? metaHtml,
      });
      await this.prisma.notification.update({
        where: { id: row.id },
        data: {
          status: NotificationStatus.SENT,
          providerMessageId: result.messageId,
          sentAt: new Date(),
          error: null,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to send notification ${notificationId}: ${message}`);
      await this.prisma.notification
        .update({
          where: { id: notificationId },
          data: {
            status: NotificationStatus.FAILED,
            error: message.slice(0, 1000),
          },
        })
        .catch(() => undefined);
    }
  }

  /**
   * Finds all QUEUED EMAIL notifications for a booking and sends them via SMTP.
   * Safe to call fire-and-forget immediately after the DB transaction commits.
   */
  async dispatchPendingEmailsForBooking(bookingId: string): Promise<void> {
    if (!this.isConfigured) return;
    try {
      const pending = await this.prisma.notification.findMany({
        where: {
          bookingId,
          channel: 'EMAIL',
          status: NotificationStatus.QUEUED,
        },
        select: { id: true },
      });
      for (const row of pending) {
        await this.dispatchNotification(row.id);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed dispatching emails for booking ${bookingId}: ${message}`);
    }
  }
}

@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
