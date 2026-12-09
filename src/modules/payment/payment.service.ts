import type {
  CreatePaymentInput,
  UpdatePaymentInput,
  PaymentResponse,
  CreateCheckoutOrderInput,
  CheckoutOrderResponse,
} from './payment.schemas.js';
import { PaymentResponseSchema } from './payment.schemas.js';
import type { PaymentRepository } from './payment.repository.js';
import type { Payment } from '../../generated/prisma/client.js';
import {
  BadRequestError,
  NotFoundError,
  InternalServerError,
} from '../../utils/errors.js';
import { prisma } from '../../lib/prisma.js';
import type { MembershipRepository } from '../membership/membership.repository.js';
import type { MembershipPlanRepository } from '../membershipPlan/membershipPlan.repository.js';
import type { MemberRepository } from '../member/member.repository.js';
import type { MercadoPagoService } from './mercadopago.service.js';


import { type PaginatedResponse,  } from '../../shared/pagination.js';

export class PaymentService {
  constructor(
    private readonly repository: PaymentRepository,
    private readonly membershipRepository: MembershipRepository,
    private readonly membershipPlanRepository?: MembershipPlanRepository,
    private readonly memberRepository?: MemberRepository,
    private readonly mercadoPagoService?: MercadoPagoService,
  ) {}

  async findAll(membershipId?: number, page = 1, limit = 10): Promise<PaginatedResponse<PaymentResponse>> {
    if (membershipId) {
      const membership = await this.membershipRepository.getById(membershipId);
      if (!membership) {
        throw new NotFoundError(`Membresía con ID ${membershipId} no encontrada`);
      }
    }
    const [payments, total] = await Promise.all([
      this.repository.findAll(membershipId, page, limit),
      this.repository.count(membershipId),
    ]);
    return {
      items: payments.map((p) => this.toResponse(p)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async findOne(id: number): Promise<PaymentResponse> {
    const payment = await this.repository.findBy({ id });
    if (!payment) {
      throw new NotFoundError(`Pago con ID ${id} no encontrado`);
    }
    return this.toResponse(payment);
  }

  async getMe(userId: number): Promise<PaymentResponse[]> {
    const payments = await this.repository.findByUserId(userId);
    return payments.map((p) => this.toResponse(p));
  }

  async getMyPaymentStatus(userId: number, paymentId: number): Promise<PaymentResponse> {
    const payment = await this.repository.findByIdAndUserId(paymentId, userId);
    if (!payment) {
      throw new NotFoundError(`Pago con ID ${paymentId} no encontrado`);
    }

    if (payment.status === 'PENDING' && payment.gatewayOrderId && this.mercadoPagoService) {
      try {
        await this.processWebhookOrder(payment.gatewayOrderId);
        const refreshed = await this.repository.findByIdAndUserId(paymentId, userId);
        if (refreshed) {
          return this.toResponse(refreshed);
        }
      } catch (error) {
        console.warn(
          `[PaymentService] No se pudo sincronizar el pago ${paymentId} con Mercado Pago:`,
          error instanceof Error ? error.message : error,
        );
      }
    }

    return this.toResponse(payment);
  }

  async create(input: CreatePaymentInput): Promise<PaymentResponse> {
    const membership = await this.membershipRepository.getById(input.membershipId);
    if (!membership) {
      throw new NotFoundError(`Membresía con ID ${input.membershipId} no encontrada`);
    }

    const newPayment = await prisma.$transaction(async (tx) => {
      const created = await this.repository.create(input, tx);

      // Actualizar endDate y status de la membresía solo si el pago queda aprobado.
      if (created.status === 'APPROVED') {
        await this.membershipRepository.updateEndDate(
          created.membershipId,
          created.periodEnd,
          'ACTIVE',
          tx,
        );
      }

      return created;
    });

    return this.toResponse(newPayment);
  }

  async update(id: number, input: UpdatePaymentInput): Promise<PaymentResponse> {
    const existingPayment = await this.repository.findBy({ id });
    if (!existingPayment) {
      throw new NotFoundError(`Pago con ID ${id} no encontrado`);
    }

    if (input.membershipId && input.membershipId !== existingPayment.membershipId) {
      const membership = await this.membershipRepository.getById(input.membershipId);
      if (!membership) {
        throw new NotFoundError(`Membresía con ID ${input.membershipId} no encontrada`);
      }
    }

    const updatedPayment = await prisma.$transaction(async (tx) => {
      const updated = await this.repository.update(id, input, tx);

      // Re-sincronizar solo pagos aprobados si cambió el período o se reasignó a otra membresía.
      const periodEndChanged = input.periodEnd !== undefined;
      const membershipChanged =
        input.membershipId !== undefined &&
        input.membershipId !== existingPayment.membershipId;

      if (updated.status === 'APPROVED' && (periodEndChanged || membershipChanged)) {
        await this.membershipRepository.updateEndDate(
          updated.membershipId,
          updated.periodEnd,
          'ACTIVE',
          tx,
        );
      }

      return updated;
    });

    return this.toResponse(updatedPayment);
  }

  async remove(id: number): Promise<void> {
    const existingPayment = await this.repository.findBy({ id });
    if (!existingPayment) {
      throw new NotFoundError(`Pago con ID ${id} no encontrado`);
    }

    await this.repository.delete(id);
  }

  async createCheckoutOrder(
    userId: number,
    input: CreateCheckoutOrderInput,
  ): Promise<CheckoutOrderResponse> {
    if (!this.memberRepository) {
      throw new InternalServerError('MemberRepository no inyectado en PaymentService');
    }
    if (!this.membershipPlanRepository) {
      throw new InternalServerError('MembershipPlanRepository no inyectado en PaymentService');
    }
    if (!this.mercadoPagoService) {
      throw new InternalServerError('MercadoPagoService no inyectado en PaymentService');
    }

    // 1. Obtener socio y usuario autenticado
    const member = await this.memberRepository.getByUserId(userId);
    if (!member) {
      throw new NotFoundError('No se encontró el perfil de socio para el usuario autenticado');
    }

    // 2. Obtener membresía asociada
    const membership = await this.membershipRepository.getByUserId(userId);
    if (!membership) {
      throw new NotFoundError('No se encontró una membresía vinculada al socio');
    }

    // 3. Validar que el socio solo renueve su plan actual y obtener el plan
    if (input.membershipPlanId !== membership.membershipPlanId) {
      throw new BadRequestError(
        'Solo podés renovar tu plan de membresía actual. Para cambiar de plan, contactá a un administrador.',
      );
    }

    const plan = await this.membershipPlanRepository.findOne(input.membershipPlanId);
    if (!plan) {
      throw new NotFoundError(`Plan de membresía con ID ${input.membershipPlanId} no encontrado`);
    }

    // 4. Calcular período estimado (si la membresía sigue activa, arranca al vencer; si no, desde hoy)
    const now = new Date();
    const isMembershipActive = membership.status === 'ACTIVE' && membership.endDate > now;
    const periodStart = isMembershipActive ? new Date(membership.endDate) : new Date(now);
    const periodEnd = new Date(
      periodStart.getTime() + plan.durationDays * 24 * 60 * 60 * 1000,
    );

    // 5. Generar referencia externa única
    const externalReference = `PAY_MEM_${membership.id}_${Date.now()}`;

    // 6. Persistir el intento de pago en estado PENDING
    const pendingPayment = await this.repository.create({
      membershipId: membership.id,
      amount: plan.price,
      method: 'MERCADO_PAGO',
      status: 'PENDING',
      periodStart,
      periodEnd,
      paymentDate: now,
      externalReference,
    });

    // 7. Llamar a Mercado Pago Orders API (Checkout Pro)
    const mpOrder = await this.mercadoPagoService.createCheckoutOrder({
      externalReference,
      title: `Plan ${plan.name}`,
      description: plan.description ?? `Suscripción ${plan.name} (${plan.durationDays} días)`,
      unitPrice: plan.price,
      payerEmail: member.user.email,
    });

    // 8. Asociar el ID devuelto por Mercado Pago
    await this.repository.setGatewayOrderId(pendingPayment.id, mpOrder.orderId);

    return {
      checkoutUrl: mpOrder.checkoutUrl,
      orderId: mpOrder.orderId,
      externalReference,
      paymentId: pendingPayment.id,
    };
  }

  async processWebhookOrder(orderId: string): Promise<void> {
    if (!this.mercadoPagoService) {
      throw new InternalServerError('MercadoPagoService no inyectado en PaymentService');
    }

    const order = await this.mercadoPagoService.getOrderById(orderId);
    if (!order) {
      return;
    }

    let payment = await this.repository.findBy({ gatewayOrderId: order.id });
    if (!payment && order.external_reference) {
      payment = await this.repository.findBy({ externalReference: order.external_reference });
    }

    if (!payment) {
      console.warn(`[PaymentService] No se encontró pago para orden MP: ${orderId}`);
      return;
    }

    if (payment.status === 'APPROVED') {
      // Ya fue procesado previamente. No hacer nada para no extender la membresía dos veces
      return;
    }

    const txPayments = order.transactions?.payments ?? [];
    const latestTxPayment = txPayments[txPayments.length - 1];

    if (process.env.NODE_ENV !== 'test') {
      console.info(
        `[PaymentService] Orden MP ${orderId}: status=${order.status ?? 'none'}, status_detail=${order.status_detail ?? 'none'}, tx_status=${latestTxPayment?.status ?? 'none'}, tx_detail=${latestTxPayment?.status_detail ?? 'none'}`,
      );
    }

    const isApproved = order.status === 'processed' && order.status_detail === 'accredited';

    if (isApproved) {
      const gatewayPaymentId = latestTxPayment?.id ?? txPayments[0]?.id;
      const now = new Date();

      await prisma.$transaction(async (tx) => {
        // Bloquear la fila de la membresía primero para serializar aprobaciones concurrentes
        const membership = await this.membershipRepository.getByIdForUpdate(
          payment.membershipId,
          tx,
        );
        if (!membership) {
          throw new NotFoundError(
            `Membresía con ID ${payment.membershipId} no encontrada`,
          );
        }

        // Releer el pago dentro de la transacción serializada
        const lockedPayment = await this.repository.findBy({ id: payment.id }, tx);
        if (!lockedPayment || lockedPayment.status === 'APPROVED') {
          return;
        }

        // Recalcular el período dinámicamente sobre el vencimiento actual de la membresía
        const purchasedDurationMs = Math.max(
          0,
          lockedPayment.periodEnd.getTime() - lockedPayment.periodStart.getTime(),
        );
        const isMembershipActive =
          membership.status === 'ACTIVE' && membership.endDate > now;
        const periodStart = isMembershipActive
          ? new Date(membership.endDate)
          : new Date(now);
        const periodEnd = new Date(periodStart.getTime() + purchasedDurationMs);

        // Reclamar atómicamente el pago si aún no fue aprobado
        const claimed = await this.repository.approveIfNotApproved(
          lockedPayment.id,
          {
            gatewayPaymentId: gatewayPaymentId ? String(gatewayPaymentId) : undefined,
            paymentDate: now,
            periodStart,
            periodEnd,
          },
          tx,
        );
        if (!claimed) {
          return;
        }

        await this.membershipRepository.updateEndDate(
          lockedPayment.membershipId,
          periodEnd,
          'ACTIVE',
          tx,
        );
      });
      return;
    }

    const isCancelled =
      order.status === 'canceled' ||
      order.status === 'expired' ||
      latestTxPayment?.status === 'canceled';
    if (isCancelled && payment.status !== 'CANCELLED') {
      await this.repository.update(payment.id, {
        status: 'CANCELLED',
      });
      return;
    }

    const isRejected =
      order.status === 'failed' ||
      order.status_detail === 'rejected' ||
      order.status_detail === 'rejected_by_issuer' ||
      latestTxPayment?.status === 'failed' ||
      latestTxPayment?.status === 'rejected';
    if (isRejected && payment.status !== 'REJECTED') {
      await this.repository.update(payment.id, {
        status: 'REJECTED',
        ...(latestTxPayment?.id ? { gatewayPaymentId: String(latestTxPayment.id) } : {}),
      });
    }
  }

  private toResponse(payment: Payment): PaymentResponse {
    return PaymentResponseSchema.parse(payment);
  }
}
