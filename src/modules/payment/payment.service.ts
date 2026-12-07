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
import { NotFoundError, InternalServerError } from '../../utils/errors.js';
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

    const newPayment = await this.repository.create(input);

    // Actualizar endDate y status de la membresía con el período del pago reciente.
    await this.membershipRepository.updateEndDate(
      newPayment.membershipId,
      newPayment.periodEnd,
      'ACTIVE',
    );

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

    const updatedPayment = await this.repository.update(id, input);

    // Re-sincronizar si cambió el período o se reasignó a otra membresía.
    const periodEndChanged = input.periodEnd !== undefined;
    const membershipChanged =
      input.membershipId !== undefined &&
      input.membershipId !== existingPayment.membershipId;

    if (periodEndChanged || membershipChanged) {
      await this.membershipRepository.updateEndDate(
        updatedPayment.membershipId,
        updatedPayment.periodEnd,
        'ACTIVE',
      );
    }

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

    // 3. Obtener el plan a adquirir
    const plan = await this.membershipPlanRepository.findOne(input.membershipPlanId);
    if (!plan) {
      throw new NotFoundError(`Plan de membresía con ID ${input.membershipPlanId} no encontrado`);
    }

    // 4. Calcular período (si la membresía sigue activa, arranca al vencer; si no, desde hoy)
    const now = new Date();
    const isMembershipActive = membership.status === 'ACTIVE' && membership.endDate > now;
    const periodStart = isMembershipActive ? new Date(membership.endDate) : new Date(now);
    const periodEnd = new Date(periodStart);
    periodEnd.setDate(periodStart.getDate() + plan.durationDays);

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

      await this.repository.update(payment.id, {
        status: 'APPROVED',
        gatewayPaymentId: gatewayPaymentId ? String(gatewayPaymentId) : undefined,
        paymentDate: new Date(),
      });

      await this.membershipRepository.updateEndDate(
        payment.membershipId,
        payment.periodEnd,
        'ACTIVE',
      );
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
