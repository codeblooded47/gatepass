import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { Prisma, Role, type RefreshToken, type User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.module.js';
import { getClientIp, getUserAgent } from '../common/utils/request-meta.js';
import { renderOtpEmailHtml } from '../mail/email-templates.js';
import { MailService } from '../mail/mail.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const BCRYPT_ROUNDS = 12;

const NOT_REVOKED: Prisma.RefreshTokenWhereInput = {
  revokedAt: null,
};

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: SafeUser;
}

export function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone ?? null,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
  };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  private dummyHashPromise?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  private get dummyHash(): Promise<string> {
    this.dummyHashPromise ??= bcrypt.hash(
      'spotlight-timing-guard-value',
      BCRYPT_ROUNDS,
    );
    return this.dummyHashPromise;
  }

  private refreshExpiry(): Date {
    const days = Number(this.config.get('JWT_REFRESH_EXPIRES_DAYS', 7));
    const safeDays = Number.isFinite(days) && days > 0 ? days : 7;
    return new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000);
  }

  private async signAccessToken(user: User): Promise<string> {
    const expiresIn = this.config.get<string>(
      'JWT_ACCESS_EXPIRES_IN',
      '15m',
    ) as JwtSignOptions['expiresIn'];
    return this.jwt.signAsync(
      { sub: user.id, role: user.role, tv: user.tokenVersion },
      { expiresIn },
    );
  }

  private generateRefreshToken(): { token: string; hash: string } {
    const token = randomBytes(48).toString('base64url');
    return { token, hash: hashToken(token) };
  }

  private async issueTokens(
    user: User,
    req?: Request,
    familyId?: string,
  ): Promise<AuthTokens> {
    const next = this.generateRefreshToken();
    const expiresAt = this.refreshExpiry();
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: next.hash,
        familyId: familyId ?? randomUUID(),
        expiresAt,
        revokedAt: null,
        ip: getClientIp(req) ?? null,
        userAgent: getUserAgent(req) ?? null,
      },
    });
    // Opportunistic cleanup of this user's expired tokens.
    this.prisma.refreshToken
      .deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } })
      .catch(() => undefined);

    const accessToken = await this.signAccessToken(user);
    return { accessToken, refreshToken: next.token, user: toSafeUser(user) };
  }

  async register(dto: RegisterDto, req?: Request): Promise<AuthTokens> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    try {
      // Self-registration can only ever create CUSTOMER accounts.
      const user = await this.prisma.user.create({
        data: {
          email,
          name: dto.name.trim(),
          phone: dto.phone ?? null,
          passwordHash,
          role: Role.CUSTOMER,
        },
      });
      this.audit.log({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.register',
        entityType: 'User',
        entityId: user.id,
        req,
      });
      return this.issueTokens(user, req);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('An account with this email already exists');
      }
      throw err;
    }
  }

  async login(dto: LoginDto, req?: Request): Promise<AuthTokens> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Constant-shape failure: same generic error whether the account exists or not.
    if (!user) {
      await bcrypt.compare(dto.password, await this.dummyHash);
      throw new UnauthorizedException('Invalid email or password');
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      this.audit.log({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.login_locked',
        req,
      });
      throw new HttpException(
        'Too many failed attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!user.isActive) {
      await bcrypt.compare(dto.password, user.passwordHash);
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      const lock = attempts >= MAX_FAILED_ATTEMPTS;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: lock ? 0 : attempts,
          lockedUntil: lock
            ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
            : null,
        },
      });
      this.audit.log({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.login_failed',
        metadata: { attempts, locked: lock },
        req,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    this.audit.log({
      actorId: updated.id,
      actorRole: updated.role,
      action: 'auth.login',
      entityType: 'User',
      entityId: updated.id,
      req,
    });
    return this.issueTokens(updated, req);
  }

  async refresh(rawToken: unknown, req?: Request): Promise<AuthTokens> {
    if (!rawToken || typeof rawToken !== 'string') {
      throw new UnauthorizedException('Missing session');
    }
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      include: { user: true },
    });
    if (!record) throw new UnauthorizedException('Invalid session');

    if (record.revokedAt) {
      await this.revokeFamily(record.familyId);
      this.audit.log({
        actorId: record.userId,
        actorRole: record.user.role,
        action: 'auth.refresh_reuse_detected',
        metadata: { familyId: record.familyId },
        req,
      });
      throw new UnauthorizedException('Session has been revoked');
    }
    if (record.expiresAt <= new Date()) {
      throw new UnauthorizedException('Session expired');
    }

    const user = record.user;
    if (!user.isActive) {
      await this.revokeFamily(record.familyId);
      throw new UnauthorizedException('Session is no longer valid');
    }

    return this.rotateRefreshToken(record, user, req);
  }

  private async rotateRefreshToken(
    record: RefreshToken,
    user: User,
    req?: Request,
  ): Promise<AuthTokens> {
    const next = this.generateRefreshToken();
    const expiresAt = this.refreshExpiry();

    // Atomic claim: a refresh token can only ever be rotated once.
    const claimed = await this.prisma.$transaction(async (tx) => {
      const res = await tx.refreshToken.updateMany({
        where: { id: record.id, ...NOT_REVOKED },
        data: { revokedAt: new Date(), replacedByHash: next.hash },
      });
      if (res.count !== 1) return false;
      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: next.hash,
          familyId: record.familyId,
          expiresAt,
          revokedAt: null,
          ip: getClientIp(req) ?? null,
          userAgent: getUserAgent(req) ?? null,
        },
      });
      return true;
    });

    if (!claimed) {
      await this.revokeFamily(record.familyId);
      this.audit.log({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.refresh_reuse_detected',
        metadata: { familyId: record.familyId },
        req,
      });
      throw new UnauthorizedException('Session has been revoked');
    }

    const accessToken = await this.signAccessToken(user);
    return { accessToken, refreshToken: next.token, user: toSafeUser(user) };
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, ...NOT_REVOKED },
      data: { revokedAt: new Date() },
    });
  }

  async logout(rawToken: unknown): Promise<void> {
    if (!rawToken || typeof rawToken !== 'string') return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(rawToken), ...NOT_REVOKED },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string, req?: Request): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    await this.prisma.$transaction([
      this.prisma.refreshToken.updateMany({
        where: { userId, ...NOT_REVOKED },
        data: { revokedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      }),
    ]);
    this.audit.log({
      actorId: userId,
      actorRole: user?.role,
      action: 'auth.logout_all',
      entityType: 'User',
      entityId: userId,
      req,
    });
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    req?: Request,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Session is no longer valid');

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) throw new BadRequestException('Current password is incorrect');

    const same = await bcrypt.compare(dto.newPassword, user.passwordHash);
    if (same) {
      throw new BadRequestException(
        'New password must be different from the current password',
      );
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          tokenVersion: { increment: 1 },
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, ...NOT_REVOKED },
        data: { revokedAt: new Date() },
      }),
    ]);
    this.audit.log({
      actorId: userId,
      actorRole: user.role,
      action: 'auth.password_changed',
      entityType: 'User',
      entityId: userId,
      req,
    });
  }

  private get otpSecret(): string {
    return this.config.get<string>('JWT_SECRET') ?? 'spotlight-otp-secret';
  }

  private signOtpPayload(payload: {
    email: string;
    exp: number;
    codeHash: string;
  }): string {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', this.otpSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  /**
   * Step 1 of smart login:
   * - ADMIN / STAFF accounts -> `{ mode: 'password' }`
   * - Existing CUSTOMER or new email -> sends 6-digit OTP via SMTP -> `{ mode: 'otp', challenge }`
   */
  async identify(rawIdentifier: string, req?: Request) {
    const email = (rawIdentifier ?? '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException(
        'Please enter a valid email address (SMS login is not enabled yet).',
      );
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing && (existing.role === Role.ADMIN || existing.role === Role.STAFF)) {
      return { mode: 'password' as const, email };
    }

    if (!this.mail.isConfigured) {
      throw new BadRequestException(
        'Email verification is not configured on this server yet.',
      );
    }

    const code = String(randomInt(100000, 1000000));
    const codeHash = createHash('sha256').update(`${email}:${code}`).digest('hex');
    const exp = Date.now() + 10 * 60 * 1000;
    const challenge = this.signOtpPayload({ email, exp, codeHash });

    await this.mail.sendEmail({
      to: email,
      subject: `${code} is your Spotlight sign-in code`,
      text: `Your Spotlight verification code is ${code}. It expires in 10 minutes.`,
      html: renderOtpEmailHtml({ code, email }),
    });

    this.audit.log({
      actorId: existing?.id,
      actorRole: existing?.role,
      action: 'auth.otp_sent',
      entityType: 'User',
      entityId: existing?.id,
      metadata: { email },
      req,
    });

    return { mode: 'otp' as const, email, challenge, expiresInSeconds: 600 };
  }

  async verifyEmailOtp(
    params: { email: string; code: string; challenge: string },
    req?: Request,
  ): Promise<AuthTokens> {
    const email = (params.email ?? '').trim().toLowerCase();
    const code = (params.code ?? '').trim();
    const challenge = (params.challenge ?? '').trim();
    if (!email || !/^\d{6}$/.test(code) || !challenge.includes('.')) {
      throw new BadRequestException('Enter the 6-digit verification code.');
    }

    const [encoded, sig] = challenge.split('.');
    if (!encoded || !sig) {
      throw new UnauthorizedException('Invalid verification session.');
    }
    const expectedSig = createHmac('sha256', this.otpSecret)
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Invalid verification session.');
    }

    let payload: { email?: string; exp?: number; codeHash?: string };
    try {
      payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
        email?: string;
        exp?: number;
        codeHash?: string;
      };
    } catch {
      throw new UnauthorizedException('Invalid verification session.');
    }
    if (!payload.exp || payload.exp < Date.now()) {
      throw new UnauthorizedException('This code has expired. Request a new one.');
    }
    if (payload.email !== email || !payload.codeHash) {
      throw new UnauthorizedException('Code does not match this email address.');
    }

    const actualHash = createHash('sha256').update(`${email}:${code}`).digest('hex');
    const a = Buffer.from(actualHash);
    const b = Buffer.from(payload.codeHash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Incorrect verification code.');
    }

    let user = await this.prisma.user.findUnique({ where: { email } });
    if (user && (user.role === Role.ADMIN || user.role === Role.STAFF)) {
      throw new UnauthorizedException('Staff and admin accounts must sign in with a password.');
    }
    if (!user) {
      const bookingMatch = await this.prisma.booking.findFirst({
        where: { customerEmail: email },
        orderBy: { createdAt: 'desc' },
        select: { customerName: true, customerPhone: true },
      });
      const name = bookingMatch?.customerName || email.split('@')[0];
      const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_ROUNDS);
      user = await this.prisma.user.create({
        data: {
          email,
          name,
          phone: bookingMatch?.customerPhone ?? null,
          passwordHash,
          role: Role.CUSTOMER,
          isActive: true,
          lastLoginAt: new Date(),
        },
      });
    } else {
      if (!user.isActive) {
        throw new UnauthorizedException('This account has been deactivated.');
      }
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
    }

    // Link any previous guest bookings made with this email so the customer
    // sees and can manage/cancel them right away.
    await this.prisma.booking.updateMany({
      where: { customerEmail: email, customerId: null },
      data: { customerId: user.id },
    });

    this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'auth.login_otp',
      entityType: 'User',
      entityId: user.id,
      req,
    });
    return this.issueTokens(user, req);
  }

  async me(userId: string): Promise<SafeUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Session is no longer valid');
    }
    return toSafeUser(user);
  }
}
