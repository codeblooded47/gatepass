import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.module.js';
import type { AuthUser } from '../auth/types.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { MongoIdPipe } from '../common/pipes/mongo-id.pipe.js';
import { renderAdminInviteEmailHtml } from '../mail/email-templates.js';
import { MailService } from '../mail/mail.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

const BCRYPT_ROUNDS = 12;

function generateTempPassword(): string {
  return `${randomBytes(9).toString('base64url')}Aa1!`;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async list(search?: string, role?: string) {
    const cleanSearch = search?.trim();
    const roleFilter =
      role && (role === 'ADMIN' || role === 'STAFF' || role === 'CUSTOMER')
        ? (role as Role)
        : undefined;

    const users = await this.prisma.user.findMany({
      where: {
        ...(roleFilter ? { role: roleFilter } : {}),
        ...(cleanSearch
          ? {
              OR: [
                { name: { contains: cleanSearch } },
                { email: { contains: cleanSearch } },
              ],
            }
          : {}),
      },
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
      take: 200,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    return users;
  }

  async invite(
    actor: AuthUser,
    body: { name?: string; email?: string; phone?: string; role?: string },
    req?: Request,
  ) {
    const name = body.name?.trim() ?? '';
    const email = body.email?.trim().toLowerCase() ?? '';
    const phone = body.phone?.trim() || null;
    const role = body.role === 'ADMIN' ? Role.ADMIN : body.role === 'STAFF' ? Role.STAFF : null;

    if (name.length < 2) {
      throw new BadRequestException('Please enter a full name (at least 2 characters).');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Please enter a valid email address.');
    }
    if (!role) {
      throw new BadRequestException('Role must be ADMIN or STAFF.');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(
        'A user with this email already exists. Change their role from the table below instead.',
      );
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS);
    const created = await this.prisma.user.create({
      data: {
        name,
        email,
        phone,
        role,
        passwordHash,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    const webBase = (
      process.env.PUBLIC_WEB_URL?.trim() ||
      process.env.WEB_ORIGIN?.split(',')[0]?.trim() ||
      'http://localhost:5173'
    ).replace(/\/$/, '');
    const loginUrl = `${webBase}/login`;
    const roleLabel = role === Role.ADMIN ? 'Admin' : 'Staff';

    let emailSent = false;
    if (this.mail.isConfigured) {
      try {
        await this.mail.sendEmail({
          to: email,
          subject: `You're invited to Spotlight as ${roleLabel}`,
          text: `Hi ${name},\n\nYou have been invited to Spotlight as ${roleLabel}.\n\nSign in at: ${loginUrl}\nEmail: ${email}\nTemporary password: ${tempPassword}\n\nPlease change your password after signing in.`,
          html: renderAdminInviteEmailHtml({
            name,
            email,
            roleLabel,
            tempPassword,
            loginUrl,
          }),
        });
        emailSent = true;
      } catch {
        emailSent = false;
      }
    }

    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'user.invited',
      entityType: 'User',
      entityId: created.id,
      metadata: { email, role, emailSent },
      req,
    });

    return {
      user: created,
      tempPassword,
      emailSent,
    };
  }

  async update(
    actor: AuthUser,
    id: string,
    body: { role?: string; isActive?: boolean },
    req?: Request,
  ) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');

    const nextRole =
      body.role === 'ADMIN' || body.role === 'STAFF' || body.role === 'CUSTOMER'
        ? (body.role as Role)
        : undefined;
    const nextActive = typeof body.isActive === 'boolean' ? body.isActive : undefined;

    if (existing.id === actor.id) {
      if (nextRole && nextRole !== Role.ADMIN) {
        throw new BadRequestException("You can't remove your own admin role.");
      }
      if (nextActive === false) {
        throw new BadRequestException("You can't deactivate your own account.");
      }
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(nextRole ? { role: nextRole } : {}),
        ...(nextActive !== undefined ? { isActive: nextActive } : {}),
        tokenVersion: { increment: 1 },
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'user.updated',
      entityType: 'User',
      entityId: id,
      metadata: {
        email: existing.email,
        role: nextRole ?? existing.role,
        isActive: nextActive ?? existing.isActive,
      },
      req,
    });

    return updated;
  }
}

@Roles(Role.ADMIN)
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(@Query('search') search?: string, @Query('role') role?: string) {
    return this.users.list(search, role);
  }

  @Post('invite')
  invite(
    @CurrentUser() actor: AuthUser,
    @Body()
    body: { name?: string; email?: string; phone?: string; role?: string },
    @Req() req: Request,
  ) {
    return this.users.invite(actor, body, req);
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', MongoIdPipe) id: string,
    @Body() body: { role?: string; isActive?: boolean },
    @Req() req: Request,
  ) {
    return this.users.update(actor, id, body, req);
  }
}

@Module({
  controllers: [AdminUsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
