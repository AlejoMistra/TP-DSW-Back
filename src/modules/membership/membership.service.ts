import {
  CreateMembershipInput,
  MembershipResponse,
  MembershipResponseSchema,
  UpdateMembershipInput,
} from './membership.schemas.js';
import {
  MembershipRepository,
  type MembershipWithDetails,
} from './membership.repository.js';
import { MembershipPlanRepository } from '../membershipPlan/membershipPlan.repository.js';
import type { Membership } from '../../generated/prisma/client.js';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../utils/errors.js';
import {
  EXPIRATION_NOTICE_COOLDOWN_MS,
  EXPIRATION_NOTICE_DEFAULT_DAYS,
  FREE_TRIAL_DAYS,
} from '../../shared/constants.js';
import { MemberRepository } from '../member/member.repository.js';
import { EmailService } from '../../services/email/email.service.js';

import { type PaginatedResponse } from '../../shared/pagination.js';

export interface SendExpirationNoticeResult {
  membershipId: number;
  memberName: string;
  email: string;
  sentAt: Date;
  simulated: boolean;
}

export interface BatchExpirationNoticeResult {
  totalFound: number;
  sent: number;
  skipped: number;
  ineligible: number;
  errors: string[];
  simulated: boolean;
}

export class MembershipService {
  constructor(
    private readonly repository: MembershipRepository,
    private readonly membershipPlanRepository: MembershipPlanRepository,
    private readonly memberRepository: MemberRepository,
    private readonly emailService: EmailService,
  ) {}

  async getAll(
    page = 1,
    limit = 10,
  ): Promise<PaginatedResponse<MembershipResponse>> {
    const [memberships, total] = await Promise.all([
      this.repository.getAll(page, limit),
      this.repository.count(),
    ]);

    return {
      items: memberships.map((membership) => this.toResponse(membership)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async getById(id: number): Promise<MembershipResponse> {
    const membership = await this.repository.getById(id);
    if (!membership) {
      throw new NotFoundError(`Membresía con ID ${id} no encontrada`);
    }

    return this.toResponse(membership);
  }

  async getByMemberId(memberId: number): Promise<MembershipResponse> {
    const membership = await this.repository.getByMemberId(memberId);
    if (!membership) {
      throw new NotFoundError(
        `Membresía para el miembro con ID ${memberId} no encontrada`,
      );
    }
    return this.toResponse(membership);
  }

  async getMe(userId: number): Promise<MembershipResponse> {
    const membership = await this.repository.getByUserId(userId);
    if (!membership) {
      throw new NotFoundError(
        'Membresía no encontrada para el socio autenticado',
      );
    }
    return this.toResponse(membership);
  }

  async create(input: CreateMembershipInput): Promise<MembershipResponse> {
    const membership = await this.repository.create(input);
    return this.toResponse(membership);
  }

  async update(
    id: number,
    input: UpdateMembershipInput,
  ): Promise<MembershipResponse> {
    const existingMembership = await this.repository.getById(id);
    if (!existingMembership) {
      throw new NotFoundError(`Membresía con ID ${id} no encontrada`);
    }

    // Si cambia el plan, recalcular startDate/endDate desde hoy.
    // Si el body ya trae fechas explícitas, se usan tal cual (override manual admin).
    let updateData: UpdateMembershipInput & {
      lastExpirationNoticeSentAt?: Date | null;
    } = { ...input };

    if (
      input.membershipPlanId !== undefined &&
      input.membershipPlanId !== existingMembership.membershipPlanId &&
      input.startDate === undefined &&
      input.endDate === undefined
    ) {
      const plan = await this.membershipPlanRepository.findOne(
        input.membershipPlanId,
      );
      if (!plan) {
        throw new NotFoundError(
          `Plan de membresía con ID ${input.membershipPlanId} no encontrado`,
        );
      }

      const startDate = new Date();
      const endDate = new Date(startDate);
      // Sin pago asociado en este endpoint: free trial. Con fechas manuales: las del plan.
      endDate.setDate(startDate.getDate() + FREE_TRIAL_DAYS);

      updateData = {
        ...updateData,
        startDate,
        endDate,
        status: 'ACTIVE',
        lastExpirationNoticeSentAt: null,
      };
    } else if (
      input.endDate !== undefined ||
      (input.membershipPlanId !== undefined &&
        input.membershipPlanId !== existingMembership.membershipPlanId)
    ) {
      updateData = { ...updateData, lastExpirationNoticeSentAt: null };
    }

    const membership = await this.repository.update(id, updateData);

    if (this.memberRepository && input.status) {
      if (input.status === 'CANCELLED') {
        await this.memberRepository.update(membership.memberId, {
          status: 'INACTIVE',
        });
      } else if (input.status === 'ACTIVE') {
        await this.memberRepository.update(membership.memberId, {
          status: 'ACTIVE',
        });
      }
    }
    return this.toResponse(membership);
  }

  async delete(id: number): Promise<void> {
    const existingMembership = await this.repository.getById(id);
    if (!existingMembership) {
      throw new NotFoundError(`Membresía con ID ${id} no encontrada`);
    }

    await this.repository.delete(id);
  }

  private getExpiringWindow(daysAhead: number, now = new Date()) {
    const fromDate = new Date(now);
    fromDate.setHours(0, 0, 0, 0);

    const toDate = new Date(fromDate);
    toDate.setDate(toDate.getDate() + daysAhead);
    toDate.setHours(23, 59, 59, 999);

    return { fromDate, toDate };
  }

  private isWithinNoticeCooldown(
    lastSentAt: Date | null | undefined,
    now = new Date(),
  ): boolean {
    if (!lastSentAt) return false;
    return (
      now.getTime() - new Date(lastSentAt).getTime() <
      EXPIRATION_NOTICE_COOLDOWN_MS
    );
  }

  private isMembershipExpired(
    membership: Pick<Membership, 'status' | 'endDate'>,
    now = new Date(),
  ): boolean {
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    return membership.status === 'EXPIRED' || membership.endDate < startOfToday;
  }

  private isWithinExpirationNoticeWindow(
    membership: Pick<Membership, 'status' | 'endDate'>,
    daysAhead = EXPIRATION_NOTICE_DEFAULT_DAYS,
    now = new Date(),
  ): boolean {
    if (membership.status === 'EXPIRED') return true;
    const { toDate } = this.getExpiringWindow(daysAhead, now);
    return membership.endDate <= toDate;
  }

  private buildNoticeEmailPayload(
    membership: MembershipWithDetails,
    now = new Date(),
  ) {
    const memberName = `${membership.member.name} ${membership.member.surname}`.trim();
    return {
      to: membership.member.user.email,
      memberName,
      planName: membership.membershipPlan.name,
      expirationDate: membership.endDate,
      price: membership.membershipPlan.price,
      isExpired: this.isMembershipExpired(membership, now),
    };
  }

  async sendExpirationNotice(
    membershipId: number,
  ): Promise<SendExpirationNoticeResult> {
    const membership = await this.repository.getByIdWithDetails(membershipId);
    if (!membership) {
      throw new NotFoundError(`Membresía con ID ${membershipId} no encontrada`);
    }

    if (membership.status === 'CANCELLED') {
      throw new BadRequestError(
        'No se puede enviar recordatorio a una membresía cancelada',
      );
    }

    if (
      membership.member.deletedAt !== null ||
      membership.member.status !== 'ACTIVE'
    ) {
      throw new BadRequestError(
        'No se puede enviar recordatorio a un socio inactivo',
      );
    }

    if (
      membership.member.user.deletedAt !== null ||
      !membership.member.user.email
    ) {
      throw new BadRequestError(
        'El socio no tiene un correo electrónico válido',
      );
    }

    const now = new Date();
    if (!this.isWithinExpirationNoticeWindow(membership, EXPIRATION_NOTICE_DEFAULT_DAYS, now)) {
      throw new BadRequestError(
        'Solo se puede enviar recordatorio cuando la membresía vence en los próximos 5 días o ya se encuentra vencida',
      );
    }

    if (this.isWithinNoticeCooldown(membership.lastExpirationNoticeSentAt, now)) {
      throw new ConflictError(
        'Ya se envió un recordatorio a este socio en las últimas 48 horas',
      );
    }

    const payload = this.buildNoticeEmailPayload(membership, now);
    const { simulated } =
      await this.emailService.sendMembershipExpirationNotice(payload);

    const sentAt = new Date();
    await this.repository.updateLastNoticeSentAt(membership.id, sentAt);

    return {
      membershipId: membership.id,
      memberName: payload.memberName,
      email: payload.to,
      sentAt,
      simulated,
    };
  }

  async sendBatchExpirationNotices(
    daysAhead = EXPIRATION_NOTICE_DEFAULT_DAYS,
    memberIds?: number[],
  ): Promise<BatchExpirationNoticeResult> {
    const isManualSelection = Boolean(memberIds && memberIds.length > 0);
    const uniqueMemberIds = isManualSelection ? [...new Set(memberIds)] : [];

    const { fromDate, toDate } = this.getExpiringWindow(daysAhead);
    const candidates = isManualSelection
      ? await this.repository.findEligibleByMemberIds(uniqueMemberIds, toDate)
      : await this.repository.findExpiringBetween(fromDate, toDate);

    let ineligible = isManualSelection
      ? Math.max(0, uniqueMemberIds.length - candidates.length)
      : 0;

    let simulated = !this.emailService.isConfigured();
    let sent = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const candidate of candidates) {
      if (!candidate.member.user.email) {
        ineligible += 1;
        continue;
      }

      const now = new Date();
      if (this.isWithinNoticeCooldown(candidate.lastExpirationNoticeSentAt, now)) {
        skipped += 1;
        continue;
      }

      const payload = this.buildNoticeEmailPayload(candidate, now);
      try {
        const result =
          await this.emailService.sendMembershipExpirationNotice(payload);
        simulated = result.simulated;
        await this.repository.updateLastNoticeSentAt(candidate.id, new Date());
        sent += 1;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Error desconocido al enviar';
        errors.push(`${payload.memberName} (${payload.to}): ${message}`);
      }
    }

    return {
      totalFound: candidates.length,
      sent,
      skipped,
      ineligible,
      errors,
      simulated,
    };
  }

  public toResponse(membership: Membership): MembershipResponse {
    const now = new Date();
    let computedStatus = membership.status as string;
    if (membership.status === 'ACTIVE' && membership.endDate < now) {
      computedStatus = 'EXPIRED';
    }

    return MembershipResponseSchema.parse({
      id: membership.id,
      memberId: membership.memberId,
      membershipPlanId: membership.membershipPlanId,
      startDate: membership.startDate,
      endDate: membership.endDate,
      status: computedStatus,
      lastExpirationNoticeSentAt:
        membership.lastExpirationNoticeSentAt ?? null,
      createdAt: membership.createdAt,
      updatedAt: membership.updatedAt,
    });
  }
}
