import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MembershipService } from './membership.service.js';
import type { MembershipRepository, MembershipWithDetails } from './membership.repository.js';
import type { MembershipPlanRepository } from '../membershipPlan/membershipPlan.repository.js';
import type { MemberRepository } from '../member/member.repository.js';
import type { EmailService } from '../../services/email/email.service.js';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../utils/errors.js';

function makeMembershipDetails(
  overrides: Partial<MembershipWithDetails> = {},
): MembershipWithDetails {
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 3);

  return {
    id: 1,
    memberId: 10,
    membershipPlanId: 2,
    startDate: new Date('2026-11-01T00:00:00.000Z'),
    endDate: futureDate,
    status: 'ACTIVE',
    lastExpirationNoticeSentAt: null,
    createdAt: new Date('2026-11-01T00:00:00.000Z'),
    updatedAt: new Date('2026-11-01T00:00:00.000Z'),
    deletedAt: null,
    member: {
      id: 10,
      name: 'Juan',
      surname: 'Pérez',
      phone: '12345678',
      docType: 'DNI',
      docNumber: '30123456',
      birthDate: new Date('1995-05-10T00:00:00.000Z'),
      status: 'ACTIVE',
      userId: 100,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
      user: {
        id: 100,
        email: 'juan@example.com',
        passwordHash: 'hash',
        accountStatus: 'ACTIVE',
        role: 'MEMBER',
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        deletedAt: null,
      },
    },
    membershipPlan: {
      id: 2,
      name: 'Plan Full',
      description: 'Acceso libre',
      price: 30000,
      durationDays: 30,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    },
    ...overrides,
  };
}

describe('MembershipService - Expiration Notices', () => {
  let repository: any;
  let membershipPlanRepository: any;
  let memberRepository: any;
  let emailService: any;
  let service: MembershipService;

  beforeEach(() => {
    repository = {
      getAll: vi.fn(),
      count: vi.fn(),
      getById: vi.fn(),
      getByIdWithDetails: vi.fn(),
      findExpiringBetween: vi.fn(),
      findEligibleByMemberIds: vi.fn(),
      updateLastNoticeSentAt: vi.fn(),
      getByMemberId: vi.fn(),
      getByUserId: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
    membershipPlanRepository = {
      findOne: vi.fn(),
    };
    memberRepository = {
      update: vi.fn(),
    };
    emailService = {
      isConfigured: vi.fn().mockReturnValue(false),
      sendMembershipExpirationNotice: vi
        .fn()
        .mockResolvedValue({ simulated: true }),
    };

    service = new MembershipService(
      repository as unknown as MembershipRepository,
      membershipPlanRepository as unknown as MembershipPlanRepository,
      memberRepository as unknown as MemberRepository,
      emailService as unknown as EmailService,
    );
  });

  describe('sendExpirationNotice', () => {
    it('sends an expiration notice for an ACTIVE membership and updates lastExpirationNoticeSentAt', async () => {
      const record = makeMembershipDetails();
      repository.getByIdWithDetails.mockResolvedValue(record);

      const result = await service.sendExpirationNotice(1);

      expect(emailService.sendMembershipExpirationNotice).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'juan@example.com',
          memberName: 'Juan Pérez',
          planName: 'Plan Full',
          price: 30000,
          isExpired: false,
        }),
      );
      expect(repository.updateLastNoticeSentAt).toHaveBeenCalledWith(
        1,
        expect.any(Date),
      );
      expect(result).toMatchObject({
        membershipId: 1,
        memberName: 'Juan Pérez',
        email: 'juan@example.com',
        simulated: true,
      });
    });

    it('sends an expired notice with isExpired=true for an EXPIRED membership', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 2);
      const record = makeMembershipDetails({
        status: 'EXPIRED',
        endDate: pastDate,
      });
      repository.getByIdWithDetails.mockResolvedValue(record);

      await service.sendExpirationNotice(1);

      expect(emailService.sendMembershipExpirationNotice).toHaveBeenCalledWith(
        expect.objectContaining({
          isExpired: true,
        }),
      );
    });

    it('throws NotFoundError when membership does not exist', async () => {
      repository.getByIdWithDetails.mockResolvedValue(null);

      await expect(service.sendExpirationNotice(999)).rejects.toThrow(
        NotFoundError,
      );
    });

    it('throws BadRequestError when membership is CANCELLED or member is INACTIVE', async () => {
      repository.getByIdWithDetails.mockResolvedValue(
        makeMembershipDetails({ status: 'CANCELLED' }),
      );
      await expect(service.sendExpirationNotice(1)).rejects.toThrow(
        BadRequestError,
      );

      const inactiveMemberRecord = makeMembershipDetails();
      inactiveMemberRecord.member.status = 'INACTIVE';
      repository.getByIdWithDetails.mockResolvedValue(inactiveMemberRecord);
      await expect(service.sendExpirationNotice(1)).rejects.toThrow(
        BadRequestError,
      );
    });

    it('throws ConflictError if a notice was sent less than 48 hours ago', async () => {
      const recentDate = new Date(Date.now() - 10 * 60 * 60 * 1000);
      repository.getByIdWithDetails.mockResolvedValue(
        makeMembershipDetails({ lastExpirationNoticeSentAt: recentDate }),
      );

      await expect(service.sendExpirationNotice(1)).rejects.toThrow(
        ConflictError,
      );
      expect(emailService.sendMembershipExpirationNotice).not.toHaveBeenCalled();
    });

    it('throws BadRequestError when membership expires in more than 5 days', async () => {
      const farFutureDate = new Date();
      farFutureDate.setDate(farFutureDate.getDate() + 10);
      repository.getByIdWithDetails.mockResolvedValue(
        makeMembershipDetails({ endDate: farFutureDate }),
      );

      await expect(service.sendExpirationNotice(1)).rejects.toThrow(
        BadRequestError,
      );
      expect(emailService.sendMembershipExpirationNotice).not.toHaveBeenCalled();
    });

    it('allows resending when last notice was sent 48+ hours ago', async () => {
      const oldDate = new Date(Date.now() - 49 * 60 * 60 * 1000);
      repository.getByIdWithDetails.mockResolvedValue(
        makeMembershipDetails({ lastExpirationNoticeSentAt: oldDate }),
      );

      await service.sendExpirationNotice(1);

      expect(emailService.sendMembershipExpirationNotice).toHaveBeenCalledTimes(
        1,
      );
      expect(repository.updateLastNoticeSentAt).toHaveBeenCalledTimes(1);
    });
  });

  describe('sendBatchExpirationNotices', () => {
    it('processes automatic 5-day expiring memberships and skips those in 48h cooldown', async () => {
      const m1 = makeMembershipDetails({ id: 1, memberId: 10 });
      const m2 = makeMembershipDetails({
        id: 2,
        memberId: 11,
        lastExpirationNoticeSentAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      });
      m2.member = { ...m2.member, id: 11, user: { ...m2.member.user, email: 'ana@example.com' } };

      repository.findExpiringBetween.mockResolvedValue([m1, m2]);

      const result = await service.sendBatchExpirationNotices(5);

      expect(repository.findExpiringBetween).toHaveBeenCalledTimes(1);
      const [fromDate, toDate] = repository.findExpiringBetween.mock.calls[0];
      expect(fromDate).toBeInstanceOf(Date);
      expect(toDate).toBeInstanceOf(Date);
      expect(toDate.getTime() - fromDate.getTime()).toBeGreaterThanOrEqual(
        5 * 24 * 60 * 60 * 1000 - 1000,
      );
      expect(result).toEqual({
        totalFound: 2,
        sent: 1,
        skipped: 1,
        ineligible: 0,
        errors: [],
        simulated: true,
      });
      expect(repository.updateLastNoticeSentAt).toHaveBeenCalledTimes(1);
      expect(repository.updateLastNoticeSentAt).toHaveBeenCalledWith(
        1,
        expect.any(Date),
      );
    });

    it('processes manual memberIds selection, counts ineligible members, and continues on individual send errors', async () => {
      const m1 = makeMembershipDetails({ id: 1, memberId: 10 });
      const m2 = makeMembershipDetails({ id: 2, memberId: 11 });
      m2.member = {
        ...m2.member,
        id: 11,
        name: 'Laura',
        surname: 'Gómez',
        user: { ...m2.member.user, email: 'laura@example.com' },
      };

      repository.findEligibleByMemberIds.mockResolvedValue([m1, m2]);
      emailService.sendMembershipExpirationNotice
        .mockRejectedValueOnce(new Error('SMTP timeout'))
        .mockResolvedValueOnce({ simulated: false });

      const result = await service.sendBatchExpirationNotices(5, [10, 11, 12, 10]);

      expect(repository.findEligibleByMemberIds).toHaveBeenCalledWith(
        [10, 11, 12],
        expect.any(Date),
      );
      expect(result).toEqual({
        totalFound: 2,
        sent: 1,
        skipped: 0,
        ineligible: 1,
        errors: ['Juan Pérez (juan@example.com): SMTP timeout'],
        simulated: false,
      });
      expect(repository.updateLastNoticeSentAt).toHaveBeenCalledTimes(1);
      expect(repository.updateLastNoticeSentAt).toHaveBeenCalledWith(
        2,
        expect.any(Date),
      );
    });
  });

  describe('toResponse', () => {
    it('includes lastExpirationNoticeSentAt in serialized response', () => {
      const sentAt = new Date('2026-12-01T12:00:00.000Z');
      const record = makeMembershipDetails({ lastExpirationNoticeSentAt: sentAt });
      const response = service.toResponse(record);
      expect(response.lastExpirationNoticeSentAt).toEqual(sentAt);
    });
  });
});

