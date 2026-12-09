import { z } from 'zod';
import { PaymentSchema } from '../../generated/zod/schemas/models/Payment.schema.js';
import { IdSchema } from '../../shared/common.schemas.js';

const paymentBaseSchema = PaymentSchema.pick({
  amount: true,
  method: true,
  periodStart: true,
  periodEnd: true,
}).extend({
  membershipId: PaymentSchema.shape.membershipId.optional(),
  paymentDate: PaymentSchema.shape.paymentDate.optional(),
});

export const CreatePaymentSchema = z.object({
  body: paymentBaseSchema,
  params: z.object({
    membershipId: z.coerce.number().int().positive().optional(),
  }).optional(),
});

export const GetPaymentByIdRequestSchema = z.object({
  params: IdSchema,
});

export const UpdatePaymentSchema = z.object({
  params: IdSchema,
  body: paymentBaseSchema.partial(),
});

export const DeletePaymentRequestSchema = z.object({
  params: IdSchema,
});

import { PaginationQuerySchema } from '../../shared/pagination.js';

export const PaymentQuerySchema = z.object({
  query: PaginationQuerySchema.extend({
    membershipId: z.coerce.number().int().positive().optional(),
  }).optional(),
});

export const PaymentResponseSchema = PaymentSchema.omit({
  deletedAt: true,
});

export const CreateCheckoutOrderSchema = z.object({
  body: z.object({
    membershipPlanId: z.coerce
      .number()
      .int()
      .positive('El ID del plan debe ser mayor a 0'),
  }),
});

export const WebhookSchema = z.object({
  query: z.object({
    data: z.object({
      id: z.string(),
    }),
  }),
});

export type CreatePaymentInput = z.infer<typeof paymentBaseSchema> & { membershipId: number };
export type UpdatePaymentInput = z.infer<typeof UpdatePaymentSchema>['body'];
export type PaymentStatusInput = z.infer<typeof PaymentSchema.shape.status>;

export type CreatePaymentData = CreatePaymentInput & {
  status?: PaymentStatusInput;
  externalReference?: string | null;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
};

export type UpdatePaymentData = UpdatePaymentInput & {
  status?: PaymentStatusInput;
  externalReference?: string | null;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
};

export type PaymentResponse = z.infer<typeof PaymentResponseSchema>;
export type CreateCheckoutOrderInput = z.infer<typeof CreateCheckoutOrderSchema>['body'];

export interface CheckoutOrderResponse {
  checkoutUrl: string;
  orderId: string;
  externalReference: string;
  paymentId: number;
}
