import 'dotenv/config';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import supertest from 'supertest';
import { prismaMock } from '../mocks/prisma.mock.js';
import { app } from '../../src/app.js';
import { mercadoPagoService } from '../../src/shared/instances.js';
import { authHeader, generateTestToken } from '../helpers/auth.helper.js';
import type {
  Member,
  Membership,
  MembershipPlan,
  Payment,
  User,
} from '../../src/generated/prisma/client.js';

function buildMemberWithUser(overrides: Partial<Member> = {}) {
  const user: User = {
    id: 3,
    email: 'socio@gym.com',
    passwordHash: 'hash',
    accountStatus: 'ACTIVE',
    role: 'MEMBER',
    isActive: true,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  return {
    id: 10,
    name: 'Juan',
    surname: 'Socio',
    phone: '1122334455',
    docType: 'DNI' as const,
    docNumber: '12345678',
    birthDate: new Date('1995-01-01'),
    status: 'ACTIVE' as const,
    userId: 3,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    user,
    ...overrides,
  };
}

function buildMembership(overrides: Partial<Membership> = {}): Membership {
  const pastDate = new Date();
  pastDate.setDate(pastDate.getDate() - 5);

  return {
    id: 20,
    memberId: 10,
    membershipPlanId: 1,
    startDate: new Date('2026-01-01'),
    endDate: pastDate,
    status: 'EXPIRED',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

function buildPlan(overrides: Partial<MembershipPlan> = {}): MembershipPlan {
  return {
    id: 1,
    name: 'Mensual',
    description: 'Acceso libre 30 días',
    price: 25000,
    durationDays: 30,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

function buildPayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 100,
    membershipId: 20,
    amount: 25000 as unknown as Payment['amount'],
    method: 'MERCADO_PAGO',
    status: 'PENDING',
    externalReference: 'PAY_MEM_20_1700000000',
    gatewayOrderId: 'ORD_MP_001',
    gatewayPaymentId: null,
    paymentDate: new Date('2026-06-01'),
    periodStart: new Date('2026-06-01'),
    periodEnd: new Date('2026-07-01'),
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

describe('Mercado Pago Checkout Pro integration flow — mocked Prisma & MP SDK', () => {
  let server: http.Server;
  let request: ReturnType<typeof supertest>;
  let memberToken: string;
  let adminToken: string;

  beforeAll(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    request = supertest(`http://localhost:${port}/api`);

    adminToken = generateTestToken({ userId: 1, role: 'ADMIN' });
    memberToken = generateTestToken({ userId: 3, role: 'MEMBER' });
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    prismaMock.$transaction.mockImplementation(
      async (fn: unknown) => (fn as (tx: typeof prismaMock) => Promise<unknown>)(prismaMock),
    );
    prismaMock.$queryRaw.mockResolvedValue([{ id: 20 }] as never);
  });

  afterAll(() => {
    server.close();
  });

  describe('POST /api/payments/checkout-order', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request
        .post('/payments/checkout-order')
        .send({ membershipPlanId: 1 });

      expect(res.status).toBe(401);
    });

    it('rejects ADMIN role with 403 (MEMBER only)', async () => {
      const res = await request
        .post('/payments/checkout-order')
        .set(authHeader(adminToken))
        .send({ membershipPlanId: 1 });

      expect(res.status).toBe(403);
    });

    it('validates membershipPlanId and returns 400 on invalid input', async () => {
      const res = await request
        .post('/payments/checkout-order')
        .set(authHeader(memberToken))
        .send({ membershipPlanId: -5 });

      expect(res.status).toBe(400);
    });

    it('rejects checkout order with 400 when requested plan differs from member current plan', async () => {
      const member = buildMemberWithUser();
      const membership = buildMembership({ membershipPlanId: 1 });

      prismaMock.member.findFirst.mockResolvedValue(member as never);
      prismaMock.membership.findFirst.mockResolvedValue(membership as never);

      const res = await request
        .post('/payments/checkout-order')
        .set(authHeader(memberToken))
        .send({ membershipPlanId: 2 });

      expect(res.status).toBe(400);
      expect(prismaMock.payment.create).not.toHaveBeenCalled();
    });

    it('creates a PENDING payment, calls Mercado Pago and returns checkoutUrl', async () => {
      const member = buildMemberWithUser();
      const membership = buildMembership();
      const plan = buildPlan();
      const createdPayment = buildPayment({ gatewayOrderId: null });

      prismaMock.member.findFirst.mockResolvedValue(member as never);
      prismaMock.membership.findFirst.mockResolvedValue(membership as never);
      prismaMock.membershipPlan.findUnique.mockResolvedValue(plan as never);
      prismaMock.payment.create.mockResolvedValue(createdPayment as never);
      prismaMock.payment.update.mockResolvedValue({
        ...createdPayment,
        gatewayOrderId: 'ORD_MP_001',
      } as never);

      const createOrderSpy = vi
        .spyOn(mercadoPagoService, 'createCheckoutOrder')
        .mockResolvedValue({
          orderId: 'ORD_MP_001',
          checkoutUrl:
            'https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=ORD_MP_001',
        });

      const res = await request
        .post('/payments/checkout-order')
        .set(authHeader(memberToken))
        .send({ membershipPlanId: 1 });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        checkoutUrl:
          'https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=ORD_MP_001',
        orderId: 'ORD_MP_001',
        externalReference: expect.stringMatching(/^PAY_MEM_20_\d+$/),
        paymentId: 100,
      });
      expect(createOrderSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Plan Mensual',
          unitPrice: 25000,
          payerEmail: 'socio@gym.com',
        }),
      );
      expect(prismaMock.payment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            method: 'MERCADO_PAGO',
            status: 'PENDING',
            amount: 25000,
          }),
        }),
      );
    });
  });

  describe('POST /api/payments/webhook — all final order statuses', () => {
    it('fails closed with 401 when MERCADO_PAGO_WEBHOOK_SECRET is unset', async () => {
      const originalSecret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
      delete process.env.MERCADO_PAGO_WEBHOOK_SECRET;

      try {
        const res = await request
          .post('/payments/webhook?type=order&data.id=ORD_MP_001')
          .set('x-signature', 'ts=123,v1=anything')
          .set('x-request-id', 'req-123');

        expect(res.status).toBe(401);
        expect(res.body.error).toBe('Invalid webhook signature');
      } finally {
        if (originalSecret !== undefined) {
          process.env.MERCADO_PAGO_WEBHOOK_SECRET = originalSecret;
        }
      }
    });

    it('returns 401 when webhook signature validation fails', async () => {
      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        false,
      );

      const res = await request
        .post('/payments/webhook?type=order&data.id=ORD_MP_001')
        .set('x-signature', 'ts=123,v1=invalid')
        .set('x-request-id', 'req-123');

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Invalid webhook signature');
    });

    it('processes APPROVED order atomically: updates payment to APPROVED and activates membership', async () => {
      const pendingPayment = buildPayment({ status: 'PENDING' });
      const expiredMembership = buildMembership({ status: 'EXPIRED' });

      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        true,
      );
      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'processed',
        status_detail: 'accredited',
        external_reference: pendingPayment.externalReference!,
        transactions: {
          payments: [
            {
              id: 'PAY_MP_TX_777',
              status: 'processed',
              status_detail: 'accredited',
            },
          ],
        },
      } as never);

      prismaMock.payment.findFirst
        .mockResolvedValueOnce(pendingPayment as never)
        .mockResolvedValueOnce(pendingPayment as never);
      prismaMock.membership.findFirst.mockResolvedValue(expiredMembership as never);
      prismaMock.payment.updateMany.mockResolvedValue({ count: 1 } as never);
      prismaMock.membership.update.mockResolvedValue(
        buildMembership({ status: 'ACTIVE' }) as never,
      );

      const res = await request
        .post('/payments/webhook')
        .send({ type: 'order', data: { id: 'ORD_MP_001' } });

      expect(res.status).toBe(200);
      expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
      expect(prismaMock.payment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 100,
            deletedAt: null,
            status: { not: 'APPROVED' },
          },
          data: expect.objectContaining({
            status: 'APPROVED',
            gatewayPaymentId: 'PAY_MP_TX_777',
          }),
        }),
      );
      const approvedData = prismaMock.payment.updateMany.mock.calls[0]?.[0]?.data as {
        periodStart: Date;
        periodEnd: Date;
      };
      expect(prismaMock.membership.update).toHaveBeenCalledWith({
        where: { id: 20 },
        data: {
          endDate: approvedData.periodEnd,
          status: 'ACTIVE',
        },
      });
    });

    it('extends active membership dynamically from current endDate on stale order approval', async () => {
      const currentFutureEnd = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000);
      const activeMembership = buildMembership({
        status: 'ACTIVE',
        endDate: currentFutureEnd,
      });
      const stalePayment = buildPayment({
        status: 'PENDING',
        periodStart: new Date('2026-01-01T00:00:00.000Z'),
        periodEnd: new Date('2026-01-31T00:00:00.000Z'),
      });

      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        true,
      );
      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'processed',
        status_detail: 'accredited',
        transactions: { payments: [{ id: 'PAY_MP_TX_999' }] },
      } as never);

      prismaMock.payment.findFirst
        .mockResolvedValueOnce(stalePayment as never)
        .mockResolvedValueOnce(stalePayment as never);
      prismaMock.membership.findFirst.mockResolvedValue(activeMembership as never);
      prismaMock.payment.updateMany.mockResolvedValue({ count: 1 } as never);
      prismaMock.membership.update.mockResolvedValue(activeMembership as never);

      const res = await request
        .post('/payments/webhook')
        .send({ type: 'order', data: { id: 'ORD_MP_001' } });

      expect(res.status).toBe(200);
      const expectedEnd = new Date(
        currentFutureEnd.getTime() + 30 * 24 * 60 * 60 * 1000,
      );
      expect(prismaMock.membership.update).toHaveBeenCalledWith({
        where: { id: 20 },
        data: {
          endDate: expectedEnd,
          status: 'ACTIVE',
        },
      });
    });

    it('is idempotent when receiving duplicate APPROVED webhook', async () => {
      const approvedPayment = buildPayment({ status: 'APPROVED' });

      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        true,
      );
      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'processed',
        status_detail: 'accredited',
      } as never);

      prismaMock.payment.findFirst.mockResolvedValue(approvedPayment as never);

      const res = await request
        .post('/payments/webhook')
        .send({ type: 'order', data: { id: 'ORD_MP_001' } });

      expect(res.status).toBe(200);
      expect(prismaMock.payment.update).not.toHaveBeenCalled();
      expect(prismaMock.membership.update).not.toHaveBeenCalled();
    });

    it('processes REJECTED order (status: failed): updates payment to REJECTED without activating membership', async () => {
      const pendingPayment = buildPayment({ status: 'PENDING' });

      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        true,
      );
      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'failed',
        status_detail: 'insufficient_amount',
        external_reference: pendingPayment.externalReference!,
      } as never);

      prismaMock.payment.findFirst.mockResolvedValue(pendingPayment as never);
      prismaMock.payment.update.mockResolvedValue({
        ...pendingPayment,
        status: 'REJECTED',
      } as never);

      const res = await request
        .post('/payments/webhook')
        .send({ type: 'order', data: { id: 'ORD_MP_001' } });

      expect(res.status).toBe(200);
      expect(prismaMock.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 100 },
          data: expect.objectContaining({
            status: 'REJECTED',
          }),
        }),
      );
      expect(prismaMock.membership.update).not.toHaveBeenCalled();
    });

    it('processes CANCELLED order (status: canceled): updates payment to CANCELLED without activating membership', async () => {
      const pendingPayment = buildPayment({ status: 'PENDING' });

      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        true,
      );
      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'canceled',
        status_detail: 'canceled',
        external_reference: pendingPayment.externalReference!,
      } as never);

      prismaMock.payment.findFirst.mockResolvedValue(pendingPayment as never);
      prismaMock.payment.update.mockResolvedValue({
        ...pendingPayment,
        status: 'CANCELLED',
      } as never);

      const res = await request
        .post('/payments/webhook')
        .send({ type: 'order', data: { id: 'ORD_MP_001' } });

      expect(res.status).toBe(200);
      expect(prismaMock.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 100 },
          data: expect.objectContaining({
            status: 'CANCELLED',
          }),
        }),
      );
      expect(prismaMock.membership.update).not.toHaveBeenCalled();
    });

    it('processes REJECTED order when root status is created/action_required but latest transaction payment failed', async () => {
      const pendingPayment = buildPayment({ status: 'PENDING' });

      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        true,
      );
      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'action_required',
        status_detail: 'waiting_payment',
        external_reference: pendingPayment.externalReference!,
        transactions: {
          payments: [
            {
              id: 'PAY_MP_FAILED_123',
              status: 'failed',
              status_detail: 'rejected_by_issuer',
            },
          ],
        },
      } as never);

      prismaMock.payment.findFirst.mockResolvedValue(pendingPayment as never);
      prismaMock.payment.update.mockResolvedValue({
        ...pendingPayment,
        status: 'REJECTED',
        gatewayPaymentId: 'PAY_MP_FAILED_123',
      } as never);

      const res = await request
        .post('/payments/webhook')
        .send({ type: 'orders_v2', data: { id: 'ORD_MP_001' } });

      expect(res.status).toBe(200);
      expect(prismaMock.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 100 },
          data: expect.objectContaining({
            status: 'REJECTED',
            gatewayPaymentId: 'PAY_MP_FAILED_123',
          }),
        }),
      );
      expect(prismaMock.membership.update).not.toHaveBeenCalled();
    });

    it('processes webhook with topic=orders_v2 in query params', async () => {
      const pendingPayment = buildPayment({ status: 'PENDING' });

      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        true,
      );
      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'processed',
        status_detail: 'accredited',
        transactions: {
          payments: [{ id: 'PAY_MP_V2_999', status: 'processed' }],
        },
      } as never);

      prismaMock.payment.findFirst
        .mockResolvedValueOnce(pendingPayment as never)
        .mockResolvedValueOnce(pendingPayment as never);
      prismaMock.membership.findFirst.mockResolvedValue(
        buildMembership({ status: 'EXPIRED' }) as never,
      );
      prismaMock.payment.updateMany.mockResolvedValue({ count: 1 } as never);
      prismaMock.membership.update.mockResolvedValue(
        buildMembership({ status: 'ACTIVE' }) as never,
      );

      const res = await request.post(
        '/payments/webhook?topic=orders_v2&data.id=ORD_MP_001',
      );

      expect(res.status).toBe(200);
      expect(prismaMock.payment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 100,
            deletedAt: null,
            status: { not: 'APPROVED' },
          },
          data: expect.objectContaining({
            status: 'APPROVED',
            gatewayPaymentId: 'PAY_MP_V2_999',
          }),
        }),
      );
      expect(prismaMock.membership.update).toHaveBeenCalledTimes(1);
    });

    it('keeps payment as PENDING when order is still processing (in_process)', async () => {
      const pendingPayment = buildPayment({ status: 'PENDING' });

      vi.spyOn(mercadoPagoService, 'validateWebhookSignature').mockReturnValue(
        true,
      );
      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'processing',
        status_detail: 'in_process',
        external_reference: pendingPayment.externalReference!,
      } as never);

      prismaMock.payment.findFirst.mockResolvedValue(pendingPayment as never);

      const res = await request
        .post('/payments/webhook')
        .send({ type: 'order', data: { id: 'ORD_MP_001' } });

      expect(res.status).toBe(200);
      expect(prismaMock.payment.update).not.toHaveBeenCalled();
      expect(prismaMock.membership.update).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/payments/me/:id/status — polling & active sync fallback', () => {
    it('returns 404 if payment does not exist or belongs to another member', async () => {
      prismaMock.payment.findFirst.mockResolvedValue(null);

      const res = await request
        .get('/payments/me/999/status')
        .set(authHeader(memberToken));

      expect(res.status).toBe(404);
    });

    it('syncs a PENDING payment to APPROVED via Mercado Pago fallback', async () => {
      const pendingPayment = buildPayment({ status: 'PENDING' });
      const approvedPayment = buildPayment({
        status: 'APPROVED',
        gatewayPaymentId: 'PAY_MP_TX_888',
      });

      prismaMock.payment.findFirst
        .mockResolvedValueOnce(pendingPayment as never) // findByIdAndUserId (initial)
        .mockResolvedValueOnce(pendingPayment as never) // processWebhookOrder -> findBy
        .mockResolvedValueOnce(pendingPayment as never) // processWebhookOrder -> findBy inside tx
        .mockResolvedValueOnce(approvedPayment as never); // findByIdAndUserId (refreshed)

      prismaMock.membership.findFirst.mockResolvedValue(
        buildMembership({ status: 'EXPIRED' }) as never,
      );
      prismaMock.payment.updateMany.mockResolvedValue({ count: 1 } as never);
      prismaMock.membership.update.mockResolvedValue(
        buildMembership({ status: 'ACTIVE' }) as never,
      );

      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'processed',
        status_detail: 'accredited',
        transactions: { payments: [{ id: 'PAY_MP_TX_888' }] },
      } as never);

      const res = await request
        .get('/payments/me/100/status')
        .set(authHeader(memberToken));

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('APPROVED');
      expect(prismaMock.membership.update).toHaveBeenCalledTimes(1);
    });

    it('syncs a PENDING payment to REJECTED via Mercado Pago fallback', async () => {
      const pendingPayment = buildPayment({ status: 'PENDING' });
      const rejectedPayment = buildPayment({ status: 'REJECTED' });

      prismaMock.payment.findFirst
        .mockResolvedValueOnce(pendingPayment as never)
        .mockResolvedValueOnce(pendingPayment as never)
        .mockResolvedValueOnce(rejectedPayment as never);

      prismaMock.payment.update.mockResolvedValue(rejectedPayment as never);

      vi.spyOn(mercadoPagoService, 'getOrderById').mockResolvedValue({
        id: 'ORD_MP_001',
        status: 'failed',
        status_detail: 'rejected_by_issuer',
      } as never);

      const res = await request
        .get('/payments/me/100/status')
        .set(authHeader(memberToken));

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('REJECTED');
      expect(prismaMock.membership.update).not.toHaveBeenCalled();
    });

    it('returns APPROVED payment immediately without calling Mercado Pago', async () => {
      const approvedPayment = buildPayment({ status: 'APPROVED' });
      prismaMock.payment.findFirst.mockResolvedValue(approvedPayment as never);

      const getOrderSpy = vi.spyOn(mercadoPagoService, 'getOrderById');

      const res = await request
        .get('/payments/me/100/status')
        .set(authHeader(memberToken));

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('APPROVED');
      expect(getOrderSpy).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/payments — manual Admin payments strip status & gateway fields', () => {
    it('strips status and gateway fields from manual Admin POST body', async () => {
      const membership = buildMembership();
      const createdManualPayment = buildPayment({
        method: 'CASH',
        status: 'APPROVED',
        externalReference: null,
        gatewayOrderId: null,
        gatewayPaymentId: null,
      });

      prismaMock.membership.findFirst.mockResolvedValue(membership as never);
      prismaMock.payment.create.mockResolvedValue(createdManualPayment as never);
      prismaMock.membership.update.mockResolvedValue(
        buildMembership({ status: 'ACTIVE' }) as never,
      );

      const res = await request
        .post('/payments')
        .set(authHeader(adminToken))
        .send({
          membershipId: 20,
          amount: 25000,
          method: 'CASH',
          status: 'PENDING',
          externalReference: 'FAKE_REF',
          gatewayOrderId: 'FAKE_ORD',
          gatewayPaymentId: 'FAKE_PAY',
          periodStart: '2026-06-01T00:00:00.000Z',
          periodEnd: '2026-07-01T00:00:00.000Z',
        });

      expect(res.status).toBe(201);
      const createCallData = prismaMock.payment.create.mock.calls[0]?.[0]?.data;
      expect(createCallData?.status).toBeUndefined();
      expect(createCallData).not.toHaveProperty('externalReference');
      expect(createCallData).not.toHaveProperty('gatewayOrderId');
      expect(createCallData).not.toHaveProperty('gatewayPaymentId');
    });
  });
});
