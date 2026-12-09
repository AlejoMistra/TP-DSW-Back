import type {
  CreatePaymentData,
  UpdatePaymentData,
} from './payment.schemas.js';
import { prisma } from '../../lib/prisma.js';
import type { Payment, PaymentStatus, Prisma } from '../../generated/prisma/client.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

type FindPaymentByCriteria = {
  id?: number;
  externalReference?: string;
  gatewayOrderId?: string;
};

import { getPaginationParams } from '../../shared/pagination.js';

export class PaymentRepository {
  async findAll(
    membershipId?: number,
    page?: number,
    limit?: number,
  ): Promise<Payment[]> {
    const { take, skip } = getPaginationParams(page, limit);
    return prisma.payment.findMany({
      where: {
        deletedAt: null,
        membershipId: membershipId ?? undefined,
      },
      take,
      skip,
      orderBy: {
        periodEnd: 'desc',
      },
    });
  }

  async count(membershipId?: number): Promise<number> {
    return prisma.payment.count({
      where: {
        deletedAt: null,
        membershipId: membershipId ?? undefined,
      },
    });
  }

  // unifico findById y findByExternalReference en un solo método genérico
  async findBy(
    criteria: FindPaymentByCriteria,
    db: DbClient = prisma,
  ): Promise<Payment | null> {
    return db.payment.findFirst({
      where: {
        ...criteria,
        deletedAt: null,
      },
    });
  }

  async findById(id: number): Promise<Payment | null> {
    return prisma.payment.findFirst({
      where: {
        id,
        deletedAt: null,
      },
    });
  }

  async findByExternalReference(externalReference: string): Promise<Payment | null> {
    return prisma.payment.findFirst({
      where: {
        externalReference,
        deletedAt: null,
      },
    });
  }

  async findByUserId(userId: number): Promise<Payment[]> {
    return prisma.payment.findMany({
      where: {
        deletedAt: null,
        membership: {
          member: {
            userId,
          },
        },
      },
      orderBy: {
        paymentDate: 'desc',
      },
    });
  }

  async findByIdAndUserId(id: number, userId: number): Promise<Payment | null> {
    return prisma.payment.findFirst({
      where: {
        id,
        deletedAt: null,
        membership: {
          member: {
            userId,
          },
        },
      },
    });
  }

  async findLatestByMembershipId(
    membershipId: number,
  ): Promise<Payment | null> {
    return prisma.payment.findFirst({
      where: {
        membershipId,
        deletedAt: null,
      },
      orderBy: {
        periodEnd: 'desc',
      },
    });
  }

  async create(
    payment: CreatePaymentData,
    db: DbClient = prisma,
  ): Promise<Payment> {
    return db.payment.create({
      data: {
        membership: { connect: { id: payment.membershipId } },
        amount: payment.amount,
        method: payment.method,
        status: payment.status ?? undefined,
        ...(payment.externalReference !== undefined
          ? { externalReference: payment.externalReference }
          : {}),
        ...(payment.gatewayOrderId !== undefined
          ? { gatewayOrderId: payment.gatewayOrderId }
          : {}),
        ...(payment.gatewayPaymentId !== undefined
          ? { gatewayPaymentId: payment.gatewayPaymentId }
          : {}),
        paymentDate: payment.paymentDate
          ? new Date(payment.paymentDate)
          : new Date(),
        periodStart: new Date(payment.periodStart),
        periodEnd: new Date(payment.periodEnd),
      },
    });
  }

  async update(
    id: number,
    payment: UpdatePaymentData,
    db: DbClient = prisma,
  ): Promise<Payment> {
    return db.payment.update({
      where: { id },
      data: {
        membershipId: payment.membershipId ?? undefined,
        amount: payment.amount ?? undefined,
        method: payment.method ?? undefined,
        status: payment.status ?? undefined,
        ...(payment.externalReference !== undefined
          ? { externalReference: payment.externalReference }
          : {}),
        ...(payment.gatewayOrderId !== undefined
          ? { gatewayOrderId: payment.gatewayOrderId }
          : {}),
        ...(payment.gatewayPaymentId !== undefined
          ? { gatewayPaymentId: payment.gatewayPaymentId }
          : {}),
        paymentDate: payment.paymentDate
          ? new Date(payment.paymentDate)
          : undefined,
        periodStart: payment.periodStart
          ? new Date(payment.periodStart)
          : undefined,
        periodEnd: payment.periodEnd ? new Date(payment.periodEnd) : undefined,
      },
    });
  }

  async approveIfNotApproved(
    id: number,
    data: {
      gatewayPaymentId?: string;
      paymentDate: Date;
      periodStart: Date;
      periodEnd: Date;
    },
    db: DbClient = prisma,
  ): Promise<boolean> {
    const result = await db.payment.updateMany({
      where: {
        id,
        deletedAt: null,
        status: { not: 'APPROVED' },
      },
      data: {
        status: 'APPROVED',
        ...(data.gatewayPaymentId !== undefined
          ? { gatewayPaymentId: data.gatewayPaymentId }
          : {}),
        paymentDate: data.paymentDate,
        periodStart: data.periodStart,
        periodEnd: data.periodEnd,
      },
    });
    return result.count > 0;
  }

  async setGatewayOrderId(id: number, gatewayOrderId: string): Promise<Payment> {
    return prisma.payment.update({
      where: { id },
      data: { gatewayOrderId },
    });
  }

  async updateStatusByExternalReference(
    externalReference: string,
    status: PaymentStatus,
    gatewayPaymentId?: string,
  ): Promise<Payment> {
    return prisma.payment.update({
      where: { externalReference },
      data: {
        status,
        ...(gatewayPaymentId && { gatewayPaymentId }),
      },
    });
  }

  async delete(id: number): Promise<Payment> {
    return prisma.payment.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }
}
