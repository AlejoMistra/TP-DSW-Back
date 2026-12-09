import { z } from 'zod';
import { MembershipSchema } from '../../generated/zod/schemas/models/Membership.schema.js';
import { MembershipStatusSchema } from '../../generated/zod/schemas/enums/MembershipStatus.schema.js';
import { IdSchema } from '../../shared/common.schemas.js';
import { PaginationQuerySchema } from '../../shared/pagination.js';
import { EXPIRATION_NOTICE_DEFAULT_DAYS } from '../../shared/constants.js';

export const ListMembershipsSchema = z.object({
  query: PaginationQuerySchema.optional(),
});

const membershipCreateBodySchema = MembershipSchema.pick({
  memberId: true,
  membershipPlanId: true,
  startDate: true,
  endDate: true,
  status: true,
});

const membershipUpdateBodySchema = MembershipSchema.pick({
  memberId: true,
  membershipPlanId: true,
  startDate: true,
  endDate: true,
}).extend({
  status: MembershipStatusSchema,
}).partial().refine((data) => Object.keys(data).length > 0, {
  message: 'Se debe proporcionar al menos un campo para actualizar',
});

export const CreateMembershipSchema = z.object({
  body: membershipCreateBodySchema,
});

export const GetMembershipByIdRequestSchema = z.object({
  params: IdSchema,
});

export const GetMembershipByMemberIdRequestSchema = z.object({
  params: z.object({
    memberId: IdSchema.shape.id,
  }),
});

export const UpdateMembershipSchema = z.object({
  params: IdSchema,
  body: membershipUpdateBodySchema,
});

export const DeleteMembershipRequestSchema = z.object({
  params: IdSchema,
});

export const SendExpirationNoticeRequestSchema = z.object({
  params: IdSchema,
});

export const SendBatchExpirationNoticesSchema = z.object({
  body: z
    .object({
      daysAhead: z.coerce
        .number()
        .int()
        .min(1, 'Los días deben ser al menos 1')
        .max(30, 'Los días no pueden superar 30')
        .default(EXPIRATION_NOTICE_DEFAULT_DAYS),
      memberIds: z
        .array(z.coerce.number().int().positive('ID de socio inválido'))
        .min(1, 'Debe seleccionar al menos un socio')
        .max(200, 'Se pueden notificar como máximo 200 socios por lote')
        .optional(),
    })
    .optional()
    .default({ daysAhead: EXPIRATION_NOTICE_DEFAULT_DAYS }),
});

export const MembershipResponseSchema = MembershipSchema.omit({
  deletedAt: true,
}).extend({
  status: z.string(),
});

export type CreateMembershipInput = z.infer<typeof CreateMembershipSchema>['body'];
export type UpdateMembershipInput = z.infer<typeof UpdateMembershipSchema>['body'];
export type SendBatchExpirationNoticesInput = z.infer<
  typeof SendBatchExpirationNoticesSchema
>['body'];
export type MembershipResponse = z.infer<typeof MembershipResponseSchema>;