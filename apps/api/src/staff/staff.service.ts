import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.module.js';
import type { AuthUser } from '../auth/types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AssignGateDto,
  CreateStaffDto,
  UpdateStaffDto,
} from './dto/staff.dto.js';

const BCRYPT_ROUNDS = 12;

const assignmentSelect = {
  id: true,
  eventId: true,
  gateId: true,
  isActive: true,
  createdAt: true,
  event: {
    select: { id: true, title: true, slug: true, status: true, startsAt: true },
  },
  gate: { select: { id: true, name: true, isActive: true } },
};

const staffSelect = {
  id: true,
  email: true,
  name: true,
  phone: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  staffAssignments: {
    orderBy: { createdAt: 'asc' as const },
    select: assignmentSelect,
  },
};

const NOT_REVOKED = {
  revokedAt: null,
};

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    return this.prisma.user.findMany({
      where: { role: Role.STAFF },
      orderBy: { createdAt: 'desc' },
      select: staffSelect,
    });
  }

  async getById(id: string) {
    const staff = await this.prisma.user.findFirst({
      where: { id, role: Role.STAFF },
      select: staffSelect,
    });
    if (!staff) throw new NotFoundException('Staff member not found');
    return staff;
  }

  async create(dto: CreateStaffDto, actor: AuthUser, req?: Request) {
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
      const staff = await this.prisma.user.create({
        data: {
          email,
          name: dto.name.trim(),
          phone: dto.phone ?? null,
          passwordHash,
          role: Role.STAFF,
        },
        select: { id: true },
      });
      this.audit.log({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'staff.created',
        entityType: 'User',
        entityId: staff.id,
        metadata: { email },
        req,
      });
      return this.getById(staff.id);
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

  async update(
    id: string,
    dto: UpdateStaffDto,
    actor: AuthUser,
    req?: Request,
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { id, role: Role.STAFF },
      select: { id: true, isActive: true, email: true },
    });
    if (!existing) throw new NotFoundException('Staff member not found');

    const data: Prisma.UserUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.phone !== undefined) data.phone = dto.phone;

    const revokeSessions = dto.password !== undefined || dto.isActive === false;
    if (dto.password !== undefined) {
      data.passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
      data.passwordChangedAt = new Date();
    }
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (revokeSessions) data.tokenVersion = { increment: 1 };

    const ops: Prisma.PrismaPromise<unknown>[] = [
      this.prisma.user.update({ where: { id }, data }),
    ];
    if (revokeSessions) {
      ops.push(
        this.prisma.refreshToken.updateMany({
          where: { userId: id, ...NOT_REVOKED },
          data: { revokedAt: new Date() },
        }),
      );
    }
    await this.prisma.$transaction(ops);

    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'staff.updated',
      entityType: 'User',
      entityId: id,
      metadata: {
        passwordReset: dto.password !== undefined,
        isActive: dto.isActive,
      },
      req,
    });
    return this.getById(id);
  }

  async assignGate(
    staffId: string,
    dto: AssignGateDto,
    actor: AuthUser,
    req?: Request,
  ) {
    const staff = await this.prisma.user.findFirst({
      where: { id: staffId, role: Role.STAFF },
      select: { id: true },
    });
    if (!staff) throw new NotFoundException('Staff member not found');

    const gate = await this.prisma.gate.findUnique({
      where: { id: dto.gateId },
      select: { id: true, eventId: true, name: true },
    });
    if (!gate) throw new NotFoundException('Gate not found');
    if (gate.eventId !== dto.eventId) {
      throw new ConflictException('Gate does not belong to the selected event');
    }

    const existing = await this.prisma.staffAssignment.findFirst({
      where: { staffId, eventId: dto.eventId, gateId: dto.gateId },
    });
    if (existing) {
      if (!existing.isActive) {
        return this.prisma.staffAssignment.update({
          where: { id: existing.id },
          data: { isActive: true },
        });
      }
      return existing;
    }

    const assignment = await this.prisma.staffAssignment.create({
      data: { staffId, eventId: dto.eventId, gateId: dto.gateId },
    });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'staff.gate_assigned',
      entityType: 'StaffAssignment',
      entityId: assignment.id,
      metadata: { staffId, eventId: dto.eventId, gateId: dto.gateId, gateName: gate.name },
      req,
    });
    return assignment;
  }

  async removeAssignment(
    staffId: string,
    assignmentId: string,
    actor: AuthUser,
    req?: Request,
  ) {
    const assignment = await this.prisma.staffAssignment.findFirst({
      where: { id: assignmentId, staffId },
      select: { id: true, eventId: true, gateId: true },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    await this.prisma.staffAssignment.delete({ where: { id: assignmentId } });
    this.audit.log({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'staff.gate_unassigned',
      entityType: 'StaffAssignment',
      entityId: assignmentId,
      metadata: { staffId, ...assignment },
      req,
    });
    return { success: true };
  }

  async me(userId: string) {
    // Works for STAFF and ADMIN (admins can preview the staff scanner panel).
    const staff = await this.prisma.user.findUnique({
      where: { id: userId },
      select: staffSelect,
    });
    if (!staff) throw new NotFoundException('User not found');
    return staff;
  }
}
