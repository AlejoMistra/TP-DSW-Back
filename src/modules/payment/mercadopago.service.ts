import { randomUUID } from 'node:crypto';
import { MercadoPagoConfig, Order, WebhookSignatureValidator, InvalidWebhookSignatureError } from 'mercadopago';
import type { OrderResponse } from 'mercadopago/dist/clients/order/commonTypes.js';
import { mpConfig } from '../../config/mercadopago.config.js';
import { InternalServerError } from '../../utils/errors.js';

export interface CreateCheckoutOrderParams {
  externalReference: string;
  title: string;
  description?: string;
  unitPrice: number;
  payerEmail: string;
  backUrls?: {
    success?: string;
    failure?: string;
    pending?: string;
  };
}

export interface CheckoutOrderResult {
  orderId: string;
  checkoutUrl: string;
}

export class MercadoPagoService {
  private readonly orderClient: Order;

  constructor(config: MercadoPagoConfig = mpConfig) {
    this.orderClient = new Order(config);
  }

  async createCheckoutOrder(
    params: CreateCheckoutOrderParams,
  ): Promise<CheckoutOrderResult> {
    try {
      const idempotencyKey = randomUUID();
      const totalAmount = params.unitPrice.toFixed(2);

      const successUrl =
        params.backUrls?.success ?? process.env.MERCADO_PAGO_BACK_URL_SUCCESS;
      const failureUrl =
        params.backUrls?.failure ?? process.env.MERCADO_PAGO_BACK_URL_FAILURE;
      const pendingUrl =
        params.backUrls?.pending ?? process.env.MERCADO_PAGO_BACK_URL_PENDING;

      const onlineConfig =
        successUrl || failureUrl || pendingUrl
          ? {
              ...(successUrl ? { success_url: successUrl, auto_return: 'approved' as const } : {}),
              ...(failureUrl ? { failure_url: failureUrl } : {}),
              ...(pendingUrl ? { pending_url: pendingUrl } : {}),
            }
          : undefined;

      const response: OrderResponse = await this.orderClient.create({
        body: {
          type: 'online',
          processing_mode: 'manual',
          total_amount: totalAmount,
          external_reference: params.externalReference,
          description: params.description ?? params.title,
          items: [
            {
              title: params.title,
              description: params.description,
              quantity: 1,
              unit_price: totalAmount,
            },
          ],
          payer: {
            email: params.payerEmail,
          },
          ...(onlineConfig ? { config: { online: onlineConfig } } : {}),
        },
        requestOptions: {
          idempotencyKey,
        },
      });

      if (!response.id || !response.checkout_url) {
        throw new InternalServerError(
          'Mercado Pago no devolvió checkout_url o id para la orden.',
        );
      }

      return {
        orderId: response.id,
        checkoutUrl: response.checkout_url,
      };
    } catch (error) {
      if (error instanceof InternalServerError) {
        throw error;
      }
      const message =
        error instanceof Error ? error.message : 'Error desconocido de pasarela';
      throw new InternalServerError(
        `Error al crear orden en Mercado Pago: ${message}`,
      );
    }
  }

  async getOrderById(orderId: string): Promise<OrderResponse> {
    try {
      return await this.orderClient.get({ id: orderId });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Error desconocido al consultar orden';
      throw new InternalServerError(
        `Error al consultar orden en Mercado Pago (${orderId}): ${message}`,
      );
    }
  }

  validateWebhookSignature(params: {
    xSignature?: string;
    xRequestId?: string;
    dataId?: string;
  }): boolean {
    const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;

    if (!secret) {
      if(process.env.NODE_ENV !== 'test'){
        console.warn('[MercadoPago] Advertencia: MERCADO_PAGO_WEBHOOK_SECRET no configurado. Omitiendo validación de firma en webhook.');
      }
      return true;
      }
    
    try {
      WebhookSignatureValidator.validate({
        xSignature: params.xSignature,
        xRequestId: params.xRequestId,
        dataId: params.dataId,
        secret,
      });
      return true;
    } catch (error) {
      return false;
    }
  }
}
    

