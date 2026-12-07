import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PaymentService } from './payment.service.js';
import type { PaymentRepository } from './payment.repository.js';
import type { MembershipRepository } from '../membership/membership.repository.js';
import type { MembershipPlanRepository } from '../membershipPlan/membershipPlan.repository.js';
import type { MemberRepository } from '../member/member.repository.js';
import type { MercadoPagoService } from './mercadopago.service.js';
import { NotFoundError } from '../../utils/errors.js';
import type { Payment, Membership, MembershipPlan } from '../../generated/prisma/client.js';

describe('PaymentService', () => {
  let paymentRepository: {
    [K in keyof PaymentRepository]: ReturnType<typeof vi.fn>;
  };
  let membershipRepository: {
    [K in keyof MembershipRepository]: ReturnType<typeof vi.fn>;
  };
  let membershipPlanRepository: {
    [K in keyof MembershipPlanRepository]: ReturnType<typeof vi.fn>;
  };
  let memberRepository: {
    [K in keyof MemberRepository]: ReturnType<typeof vi.fn>;
  };
  let mercadoPagoService: {
    [K in keyof MercadoPagoService]: ReturnType<typeof vi.fn>;
  };
  let paymentService: PaymentService;

  beforeEach(() => {
    paymentRepository = {
      findAll: vi.fn(),
      count: vi.fn(),
      findBy: vi.fn(),
      findById: vi.fn(),
      findByExternalReference: vi.fn(),
      findByUserId: vi.fn(),
      findByIdAndUserId: vi.fn(),
      findLatestByMembershipId: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      setGatewayOrderId: vi.fn(),
      updateStatusByExternalReference: vi.fn(),
      delete: vi.fn(),
    };

    membershipRepository = {
      getAll: vi.fn(),
      count: vi.fn(),
      getById: vi.fn(),
      getByMemberId: vi.fn(),
      getByUserId: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateEndDate: vi.fn(),
      delete: vi.fn(),
    };

    membershipPlanRepository = {
      findAll: vi.fn(),
      count: vi.fn(),
      findOne: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    };

    memberRepository = {
      getAll: vi.fn(),
      count: vi.fn(),
      getOne: vi.fn(),
      getByUserId: vi.fn(),
      findByEmail: vi.fn(),
      getAllWithMembership: vi.fn(),
      countWithMembership: vi.fn(),
      add: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };

    mercadoPagoService = {
      createCheckoutOrder: vi.fn(),
      getOrderById: vi.fn(),
    } as unknown as { [K in keyof MercadoPagoService]: ReturnType<typeof vi.fn> };

    paymentService = new PaymentService(
      paymentRepository as unknown as PaymentRepository,
      membershipRepository as unknown as MembershipRepository,
      membershipPlanRepository as unknown as MembershipPlanRepository,
      memberRepository as unknown as MemberRepository,
      mercadoPagoService as unknown as MercadoPagoService,
    );
  });

  describe('createCheckoutOrder', () => {
    const mockUser = { id: 10, email: 'member@test.com' };
    const mockMember = { id: 5, userId: 10, user: mockUser };
    const mockPlan: MembershipPlan = {
      id: 2,
      name: 'Trimestral',
      description: 'Acceso total por 90 días',
      price: 45000,
      durationDays: 90,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    it('creates a PENDING payment and returns checkoutUrl when membership is active (accumulating periodEnd)', async () => {
      const futureEndDate = new Date();
      futureEndDate.setDate(futureEndDate.getDate() + 15);

      const mockMembership: Membership = {
        id: 7,
        memberId: 5,
        membershipPlanId: 1,
        startDate: new Date(),
        endDate: futureEndDate,
        status: 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      memberRepository.getByUserId.mockResolvedValue(mockMember);
      membershipRepository.getByUserId.mockResolvedValue(mockMembership);
      membershipPlanRepository.findOne.mockResolvedValue(mockPlan);

      const createdPayment: Payment = {
        id: 101,
        amount: 45000 as unknown as Payment['amount'],
        method: 'MERCADO_PAGO',
        status: 'PENDING',
        externalReference: 'PAY_MEM_7_12345678',
        gatewayOrderId: null,
        gatewayPaymentId: null,
        paymentDate: new Date(),
        periodStart: futureEndDate,
        periodEnd: new Date(futureEndDate.getTime() + 90 * 24 * 60 * 60 * 1000),
        membershipId: 7,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      paymentRepository.create.mockResolvedValue(createdPayment);
      mercadoPagoService.createCheckoutOrder.mockResolvedValue({
        orderId: 'ORD_MP_999',
        checkoutUrl: 'https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=ORD_MP_999',
      });
      paymentRepository.setGatewayOrderId.mockResolvedValue({
        ...createdPayment,
        gatewayOrderId: 'ORD_MP_999',
      });

      const result = await paymentService.createCheckoutOrder(10, {
        membershipPlanId: 2,
      });

      expect(result.checkoutUrl).toBe(
        'https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=ORD_MP_999',
      );
      expect(result.orderId).toBe('ORD_MP_999');
      expect(result.paymentId).toBe(101);
      expect(paymentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          membershipId: 7,
          amount: 45000,
          method: 'MERCADO_PAGO',
          status: 'PENDING',
          periodStart: futureEndDate,
        }),
      );
      expect(mercadoPagoService.createCheckoutOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Plan Trimestral',
          unitPrice: 45000,
          payerEmail: 'member@test.com',
        }),
      );
      expect(paymentRepository.setGatewayOrderId).toHaveBeenCalledWith(
        101,
        'ORD_MP_999',
      );
    });

    it('creates a PENDING payment starting from now when membership is expired', async () => {
      const pastEndDate = new Date();
      pastEndDate.setDate(pastEndDate.getDate() - 10);

      const mockMembership: Membership = {
        id: 7,
        memberId: 5,
        membershipPlanId: 1,
        startDate: new Date(),
        endDate: pastEndDate,
        status: 'EXPIRED',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      memberRepository.getByUserId.mockResolvedValue(mockMember);
      membershipRepository.getByUserId.mockResolvedValue(mockMembership);
      membershipPlanRepository.findOne.mockResolvedValue(mockPlan);

      paymentRepository.create.mockImplementation(async (data) => ({
        id: 102,
        ...data,
        gatewayOrderId: null,
        gatewayPaymentId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      }));

      mercadoPagoService.createCheckoutOrder.mockResolvedValue({
        orderId: 'ORD_MP_100',
        checkoutUrl: 'https://checkout.mercadopago.com/test',
      });

      const result = await paymentService.createCheckoutOrder(10, {
        membershipPlanId: 2,
      });

      expect(result.checkoutUrl).toBe('https://checkout.mercadopago.com/test');
      expect(paymentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'PENDING',
          method: 'MERCADO_PAGO',
        }),
      );
    });

    it('throws NotFoundError if member profile is not found', async () => {
      memberRepository.getByUserId.mockResolvedValue(null);

      await expect(
        paymentService.createCheckoutOrder(999, { membershipPlanId: 1 }),
      ).rejects.toThrow(NotFoundError);
    });

    it('throws NotFoundError if membership is not found', async () => {
      memberRepository.getByUserId.mockResolvedValue(mockMember);
      membershipRepository.getByUserId.mockResolvedValue(null);

      await expect(
        paymentService.createCheckoutOrder(10, { membershipPlanId: 1 }),
      ).rejects.toThrow(NotFoundError);
    });

    it('throws NotFoundError if membership plan does not exist', async () => {
      memberRepository.getByUserId.mockResolvedValue(mockMember);
      membershipRepository.getByUserId.mockResolvedValue({
        id: 7,
        endDate: new Date(),
        status: 'ACTIVE',
      });
      membershipPlanRepository.findOne.mockResolvedValue(null);

      await expect(
        paymentService.createCheckoutOrder(10, { membershipPlanId: 9999 }),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('processWebhookOrder', () => {
    const mockOrderResponse = {
      id: 'ORD_TEST_123',
      status: 'processed',
      status_detail: 'accredited',
      external_reference: 'PAY_MEM_1_123456789',
      transactions: {
        payments: [
          {
            id: 'PAY_TX_999',
            status: 'processed',
            status_detail: 'accredited',
          },
        ],
      },
    };

    const mockPendingPayment = {
      id: 50,
      membershipId: 1,
      amount: 15000,
      method: 'MERCADO_PAGO',
      status: 'PENDING',
      periodStart: new Date('2026-06-01'),
      periodEnd: new Date('2026-07-01'),
      gatewayOrderId: 'ORD_TEST_123',
      externalReference: 'PAY_MEM_1_123456789',
      gatewayPaymentId: null,
      paymentDate: new Date('2026-06-01'),
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    it('processes approved order, updates payment to APPROVED and activates membership', async () => {
      mercadoPagoService.getOrderById.mockResolvedValue(mockOrderResponse);
      paymentRepository.findBy.mockResolvedValue(mockPendingPayment);

      await paymentService.processWebhookOrder('ORD_TEST_123');

      expect(mercadoPagoService.getOrderById).toHaveBeenCalledWith('ORD_TEST_123');
      expect(paymentRepository.update).toHaveBeenCalledWith(50, {
        status: 'APPROVED',
        gatewayPaymentId: 'PAY_TX_999',
        paymentDate: expect.any(Date),
      });
      expect(membershipRepository.updateEndDate).toHaveBeenCalledWith(
        1,
        mockPendingPayment.periodEnd,
        'ACTIVE',
      );
    });

    it('is idempotent: skips processing if payment is already APPROVED', async () => {
      mercadoPagoService.getOrderById.mockResolvedValue(mockOrderResponse);
      paymentRepository.findBy.mockResolvedValue({
        ...mockPendingPayment,
        status: 'APPROVED',
      });

      await paymentService.processWebhookOrder('ORD_TEST_123');

      expect(paymentRepository.update).not.toHaveBeenCalled();
      expect(membershipRepository.updateEndDate).not.toHaveBeenCalled();
    });

    it('marks payment as REJECTED and does not activate membership if order fails', async () => {
      mercadoPagoService.getOrderById.mockResolvedValue({
        ...mockOrderResponse,
        status: 'failed',
        status_detail: 'rejected_by_issuer',
      });
      paymentRepository.findBy.mockResolvedValue(mockPendingPayment);

      await paymentService.processWebhookOrder('ORD_TEST_123');

      expect(paymentRepository.update).toHaveBeenCalledWith(50, {
        status: 'REJECTED',
        gatewayPaymentId: 'PAY_TX_999',
      });
      expect(membershipRepository.updateEndDate).not.toHaveBeenCalled();
    });

    it('marks payment as CANCELLED and does not activate membership if order is canceled', async () => {
      mercadoPagoService.getOrderById.mockResolvedValue({
        ...mockOrderResponse,
        status: 'canceled',
        status_detail: 'canceled_by_user',
      });
      paymentRepository.findBy.mockResolvedValue(mockPendingPayment);

      await paymentService.processWebhookOrder('ORD_TEST_123');

      expect(paymentRepository.update).toHaveBeenCalledWith(50, {
        status: 'CANCELLED',
      });
      expect(membershipRepository.updateEndDate).not.toHaveBeenCalled();
    });

    it('exits cleanly if no corresponding payment is found', async () => {
      mercadoPagoService.getOrderById.mockResolvedValue(mockOrderResponse);
      paymentRepository.findBy.mockResolvedValue(null);

      await paymentService.processWebhookOrder('ORD_TEST_123');

      expect(paymentRepository.update).not.toHaveBeenCalled();
      expect(membershipRepository.updateEndDate).not.toHaveBeenCalled();
    });
  });

  describe('getMyPaymentStatus', () => {
    const basePayment = {
      id: 50,
      membershipId: 1,
      amount: 15000,
      method: 'MERCADO_PAGO',
      status: 'PENDING',
      periodStart: new Date('2026-06-01'),
      periodEnd: new Date('2026-07-01'),
      gatewayOrderId: 'ORD_TEST_123',
      externalReference: 'PAY_MEM_1_123456789',
      gatewayPaymentId: null,
      paymentDate: new Date('2026-06-01'),
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    it('syncs PENDING payment with Mercado Pago and returns updated status', async () => {
      const approvedPayment = { ...basePayment, status: 'APPROVED', gatewayPaymentId: 'PAY_TX_999' };

      paymentRepository.findByIdAndUserId
        .mockResolvedValueOnce(basePayment)
        .mockResolvedValueOnce(approvedPayment);
      mercadoPagoService.getOrderById.mockResolvedValue({
        id: 'ORD_TEST_123',
        status: 'processed',
        status_detail: 'accredited',
        external_reference: 'PAY_MEM_1_123456789',
        transactions: { payments: [{ id: 'PAY_TX_999' }] },
      });
      paymentRepository.findBy.mockResolvedValue(basePayment);

      const result = await paymentService.getMyPaymentStatus(10, 50);

      expect(mercadoPagoService.getOrderById).toHaveBeenCalledWith('ORD_TEST_123');
      expect(result.status).toBe('APPROVED');
    });

    it('returns APPROVED payment without calling Mercado Pago', async () => {
      const approvedPayment = { ...basePayment, status: 'APPROVED' };
      paymentRepository.findByIdAndUserId.mockResolvedValue(approvedPayment);

      const result = await paymentService.getMyPaymentStatus(10, 50);

      expect(mercadoPagoService.getOrderById).not.toHaveBeenCalled();
      expect(result.status).toBe('APPROVED');
    });

    it('throws NotFoundError when payment does not belong to user', async () => {
      paymentRepository.findByIdAndUserId.mockResolvedValue(null);

      await expect(paymentService.getMyPaymentStatus(99, 50)).rejects.toThrow(NotFoundError);
    });
  });
});

