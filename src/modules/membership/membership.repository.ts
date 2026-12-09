import type {
  CreateMembershipInput,
  UpdateMembershipInput,
} from './membership.schemas.js';
import { prisma } from '../../lib/prisma.js';
import type {
  Member,
  Membership,
  MembershipPlan,
  MembershipStatus,
  Prisma,
  User,
} from '../../generated/prisma/client.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

export type MembershipWithDetails = Membership & {
  member: Member & { user: User };
  membershipPlan: MembershipPlan;
};

import { getPaginationParams } from '../../shared/pagination.js';

export class MembershipRepository {
  async getAll(page?: number, limit?: number): Promise<Membership[]> {
    const { take, skip } = getPaginationParams(page, limit);
    return prisma.membership.findMany({
      where: {
        deletedAt: null,
      },
      take,
      skip,
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async count(): Promise<number> {
    return prisma.membership.count({
      where: {
        deletedAt: null,
      },
    });
  }

  async getById(id: number, db: DbClient = prisma): Promise<Membership | null> {
    return db.membership.findFirst({
      where: { id, deletedAt: null },
    });
  }

  async getByIdForUpdate(
    id: number,
    db: DbClient = prisma,
  ): Promise<Membership | null> {
    await db.$queryRaw`SELECT id FROM memberships WHERE id = ${id} AND deletedAt IS NULL FOR UPDATE`;
    return db.membership.findFirst({
      where: { id, deletedAt: null },
    });
  }

  async getByIdWithDetails(id: number): Promise<MembershipWithDetails | null> {
    return prisma.membership.findFirst({
      where: { id, deletedAt: null },
      include: {
        member: {
          include: {
            user: true,
          },
        },
        membershipPlan: true,
      },
    });
  }

  async findExpiringBetween(
    fromDate: Date,
    toDate: Date,
  ): Promise<MembershipWithDetails[]> {
    return prisma.membership.findMany({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        endDate: {
          gte: fromDate,
          lte: toDate,
        },
        member: {
          deletedAt: null,
          status: 'ACTIVE',
          user: {
            deletedAt: null,
          },
        },
      },
      include: {
        member: {
          include: {
            user: true,
          },
        },
        membershipPlan: true,
      },
      orderBy: {
        endDate: 'asc',
      },
    });
  }

  async findEligibleByMemberIds(
    memberIds: number[],
    maxEndDate: Date,
  ): Promise<MembershipWithDetails[]> {
    if (memberIds.length === 0) return [];

    return prisma.membership.findMany({
      where: {
        deletedAt: null,
        memberId: { in: memberIds },
        status: { not: 'CANCELLED' },
        OR: [
          { status: 'EXPIRED' },
          { endDate: { lte: maxEndDate } },
        ],
        member: {
          deletedAt: null,
          status: 'ACTIVE',
          user: {
            deletedAt: null,
          },
        },
      },
      include: {
        member: {
          include: {
            user: true,
          },
        },
        membershipPlan: true,
      },
      orderBy: {
        endDate: 'asc',
      },
    });
  }

  async updateLastNoticeSentAt(id: number, date: Date | null): Promise<void> {
    await prisma.membership.update({
      where: { id },
      data: { lastExpirationNoticeSentAt: date },
    });
  }

  async getByMemberId(
    memberId: number,
    db: DbClient = prisma,
  ): Promise<Membership | null> {
    return db.membership.findFirst({
      where: { memberId, deletedAt: null },
    });
  }

  async getByMemberIdWithDeleted(
    memberId: number,
    db: DbClient = prisma,
  ): Promise<Membership | null> {
    return db.membership.findFirst({
      where: { memberId },
    });
  }

  async getByUserId(userId: number): Promise<Membership | null> {
    return prisma.membership.findFirst({
      where: {
        deletedAt: null,
        member: { userId },
      },
    });
  }

  async create(
    membership: CreateMembershipInput,
    db: DbClient = prisma,
  ): Promise<Membership> {
    return db.membership.create({
      data: {
        member: { connect: { id: membership.memberId } },
        membershipPlan: { connect: { id: membership.membershipPlanId } },
        startDate: membership.startDate,
        endDate: membership.endDate,
        status: membership.status,
      },
    });
  }

  async update(
    id: number,
    membership: UpdateMembershipInput & {
      deletedAt?: Date | null;
      lastExpirationNoticeSentAt?: Date | null;
    },
    db: DbClient = prisma,
  ): Promise<Membership> {
    const data: Prisma.MembershipUpdateInput = {};

    if (membership.memberId !== undefined) {
      data.member = { connect: { id: membership.memberId } };
    }
    if (membership.membershipPlanId !== undefined) {
      data.membershipPlan = { connect: { id: membership.membershipPlanId } };
    }
    if (membership.startDate !== undefined) {
      data.startDate = membership.startDate;
    }
    if (membership.endDate !== undefined) {
      data.endDate = membership.endDate;
    }
    if (membership.status !== undefined) {
      data.status = membership.status;
    }
    if ('deletedAt' in membership) {
      data.deletedAt = membership.deletedAt;
    }
    if ('lastExpirationNoticeSentAt' in membership) {
      data.lastExpirationNoticeSentAt = membership.lastExpirationNoticeSentAt;
    }

    return db.membership.update({
      where: { id },
      data,
    });
  }

  async updateEndDate(
    id: number,
    endDate: Date,
    status?: MembershipStatus,
    db: DbClient = prisma,
  ): Promise<Membership> {
    return db.membership.update({
      where: { id },
      data: { endDate, status },
    });
  }

  async delete(id: number, db: DbClient = prisma): Promise<Membership> {
    return db.membership.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }
}