import type {
  CreatePaymentInput,
  UpdatePaymentInput,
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
  async findBy(criteria: FindPaymentByCriteria): Promise<Payment | null> {
    return prisma.payment.findFirst({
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
    payment: CreatePaymentInput,
    db: DbClient = prisma,
  ): Promise<Payment> {
    return db.payment.create({
      data: {
        membership: { connect: { id: payment.membershipId } },
        amount: payment.amount,
        method: payment.method,
        status: payment.status ?? undefined,
        externalReference: payment.externalReference ?? undefined,
        gatewayOrderId: payment.gatewayOrderId ?? undefined,
        gatewayPaymentId: payment.gatewayPaymentId ?? undefined,
        paymentDate: payment.paymentDate
          ? new Date(payment.paymentDate)
          : new Date(),
        periodStart: new Date(payment.periodStart),
        periodEnd: new Date(payment.periodEnd),
      },
    });
  }

  async update(id: number, payment: UpdatePaymentInput): Promise<Payment> {
    return prisma.payment.update({
      where: { id },
      data: {
        membershipId: payment.membershipId ?? undefined,
        amount: payment.amount ?? undefined,
        method: payment.method ?? undefined,
        status: payment.status ?? undefined,
        externalReference: payment.externalReference ?? undefined,
        gatewayOrderId: payment.gatewayOrderId ?? undefined,
        gatewayPaymentId: payment.gatewayPaymentId ?? undefined,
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
