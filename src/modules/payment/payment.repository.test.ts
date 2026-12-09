import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PaymentRepository } from './payment.repository.js';
import type { Prisma } from '../../generated/prisma/client.js';

describe('PaymentRepository', () => {
  let repository: PaymentRepository;
  let mockDb: {
    payment: {
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    repository = new PaymentRepository();
    mockDb = {
      payment: {
        update: vi.fn(),
        updateMany: vi.fn(),
      },
    };
  });

  describe('update', () => {
    it('preserves explicit null values so callers can clear gateway references', async () => {
      mockDb.payment.update.mockResolvedValue({ id: 10 });

      await repository.update(
        10,
        {
          externalReference: null,
          gatewayOrderId: null,
          gatewayPaymentId: null,
        },
        mockDb as unknown as Prisma.TransactionClient,
      );

      expect(mockDb.payment.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: expect.objectContaining({
          externalReference: null,
          gatewayOrderId: null,
          gatewayPaymentId: null,
        }),
      });
    });

    it('omits gateway references when undefined so existing values stay untouched', async () => {
      mockDb.payment.update.mockResolvedValue({ id: 10 });

      await repository.update(
        10,
        { amount: 25000 },
        mockDb as unknown as Prisma.TransactionClient,
      );

      const callArg = mockDb.payment.update.mock.calls[0]?.[0];
      expect(callArg.where).toEqual({ id: 10 });
      expect(callArg.data).not.toHaveProperty('externalReference');
      expect(callArg.data).not.toHaveProperty('gatewayOrderId');
      expect(callArg.data).not.toHaveProperty('gatewayPaymentId');
      expect(callArg.data.amount).toBe(25000);
    });
  });

  describe('approveIfNotApproved', () => {
    it('returns true when updateMany atomically transitions a non-APPROVED payment', async () => {
      const paymentDate = new Date('2026-06-01T10:00:00.000Z');
      const periodStart = new Date('2026-06-01T10:00:00.000Z');
      const periodEnd = new Date('2026-07-01T10:00:00.000Z');
      mockDb.payment.updateMany.mockResolvedValue({ count: 1 });

      const claimed = await repository.approveIfNotApproved(
        50,
        {
          gatewayPaymentId: 'PAY_TX_1',
          paymentDate,
          periodStart,
          periodEnd,
        },
        mockDb as unknown as Prisma.TransactionClient,
      );

      expect(claimed).toBe(true);
      expect(mockDb.payment.updateMany).toHaveBeenCalledWith({
        where: {
          id: 50,
          deletedAt: null,
          status: { not: 'APPROVED' },
        },
        data: {
          status: 'APPROVED',
          gatewayPaymentId: 'PAY_TX_1',
          paymentDate,
          periodStart,
          periodEnd,
        },
      });
    });

    it('returns false when payment was already APPROVED concurrently', async () => {
      mockDb.payment.updateMany.mockResolvedValue({ count: 0 });

      const claimed = await repository.approveIfNotApproved(
        50,
        {
          paymentDate: new Date(),
          periodStart: new Date(),
          periodEnd: new Date(),
        },
        mockDb as unknown as Prisma.TransactionClient,
      );

      expect(claimed).toBe(false);
    });
  });
});
