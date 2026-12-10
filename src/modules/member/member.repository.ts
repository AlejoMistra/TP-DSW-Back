import { CreateMemberInput, UpdateMemberInput } from './member.schemas.js';
import {
  docType,
  Member,
  Membership,
  MembershipPlan,
  MembershipStatus,
  Prisma,
  Status,
  User,
} from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

export type MemberWithUser = Member & { user: User };
export type MemberWithUserAndMembership = Member & {
  user: User;
  membership: (Membership & { membershipPlan: MembershipPlan }) | null;
};

export type CreateMemberData = Omit<
  CreateMemberInput,
  'membershipPlanId' | 'email'
> & {
  userId: number;
};
export type UpdateMemberData = Partial<
  Omit<CreateMemberInput, 'membershipPlanId' | 'email'>
> & {
  deletedAt?: Date | null;
  status?: Status;
};

import { getPaginationParams } from '../../shared/pagination.js';

export class MemberRepository {
  async getAll(page?: number, limit?: number): Promise<MemberWithUser[]> {
    const { take, skip } = getPaginationParams(page, limit);
    return prisma.member.findMany({
      where: { deletedAt: null },
      take,
      skip,
      include: { user: true },
    });
  }

  async count(): Promise<number> {
    return prisma.member.count({
      where: { deletedAt: null },
    });
  }

  async getOne(id: number): Promise<MemberWithUser | null> {
    return prisma.member.findFirst({
      where: { id, deletedAt: null },
      include: { user: true },
    });
  }

  async getByIdWithDeleted(
    id: number,
    db: DbClient = prisma,
  ): Promise<(MemberWithUser & { membership: Membership | null }) | null> {
    return db.member.findFirst({
      where: { id },
      include: {
        user: true,
        membership: true,
      },
    });
  }

  async getByUserId(userId: number): Promise<MemberWithUser | null> {
    return prisma.member.findFirst({
      where: { userId, deletedAt: null },
      include: { user: true },
    });
  }

  async getByUserIdWithDeleted(
    userId: number,
    db: DbClient = prisma,
  ): Promise<MemberWithUser | null> {
    return db.member.findFirst({
      where: { userId },
      include: { user: true },
    });
  }

  async findByDoc(
    docType: docType,
    docNumber: string,
    db: DbClient = prisma,
  ): Promise<MemberWithUser | null> {
    return db.member.findFirst({
      where: {
        docType,
        docNumber,
        deletedAt: null,
      },
      include: { user: true },
    });
  }

  async findByDocWithDeleted(
    docType: docType,
    docNumber: string,
    db: DbClient = prisma,
  ): Promise<(MemberWithUser & { membership: Membership | null }) | null> {
    return db.member.findFirst({
      where: {
        docType,
        docNumber,
      },
      include: {
        user: true,
        membership: true,
      },
      orderBy: {
        id: 'desc',
      },
    });
  }

  async findByEmail(email: string): Promise<MemberWithUser | null> {
    return prisma.member.findFirst({
      where: {
        deletedAt: null,
        user: { email },
      },
      include: { user: true },
    });
  }

  private buildMembershipStatusWhere(
    membershipStatus?: MembershipStatus,
    now = new Date(),
  ): Prisma.MemberWhereInput {
    if (!membershipStatus) {
      return { deletedAt: null };
    }

    if (membershipStatus === 'EXPIRED') {
      return {
        deletedAt: null,
        membership: {
          is: {
            deletedAt: null,
            OR: [
              { status: 'EXPIRED' },
              { status: 'ACTIVE', endDate: { lt: now } },
            ],
          },
        },
      };
    }

    if (membershipStatus === 'ACTIVE') {
      return {
        deletedAt: null,
        membership: {
          is: {
            deletedAt: null,
            status: 'ACTIVE',
            endDate: { gte: now },
          },
        },
      };
    }

    return {
      deletedAt: null,
      membership: {
        is: {
          deletedAt: null,
          status: membershipStatus,
        },
      },
    };
  }

  async getAllWithMembership(
    page?: number,
    limit?: number,
    membershipStatus?: MembershipStatus,
    now = new Date(),
  ): Promise<MemberWithUserAndMembership[]> {
    const { take, skip } = getPaginationParams(page, limit);
    return prisma.member.findMany({
      where: this.buildMembershipStatusWhere(membershipStatus, now),
      take,
      skip,
      orderBy: { createdAt: 'desc' },
      include: {
        user: true,
        membership: {
          include: {
            membershipPlan: true,
          },
        },
      },
    });
  }

  async countWithMembership(
    membershipStatus?: MembershipStatus,
    now = new Date(),
  ): Promise<number> {
    return prisma.member.count({
      where: this.buildMembershipStatusWhere(membershipStatus, now),
    });
  }

  async add(
    props: CreateMemberData,
    db: DbClient = prisma,
  ): Promise<MemberWithUser> {
    return db.member.create({
      data: props,
      include: { user: true },
    });
  }

  async update(
    id: number,
    memberData: UpdateMemberData,
    db: DbClient = prisma,
  ): Promise<MemberWithUser> {
    return db.member.update({
      where: { id },
      data: memberData,
      include: { user: true },
    });
  }

  async delete(id: number, db: DbClient = prisma): Promise<void> {
    await db.member.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'INACTIVE' },
    });
  }
}
