import { Router } from 'express';
import {
  CreateMembershipSchema,
  GetMembershipByIdRequestSchema,
  GetMembershipByMemberIdRequestSchema,
  UpdateMembershipSchema,
  DeleteMembershipRequestSchema,
  ListMembershipsSchema,
  SendExpirationNoticeRequestSchema,
  SendBatchExpirationNoticesSchema,
} from './membership.schemas.js';
import { membershipPaymentRouter } from '../payment/payment.routes.js';
import {
  findAll,
  findOne,
  getMe,
  findByMemberId,
  create,
  update,
  remove,
  sendExpirationNotice,
  sendBatchExpirationNotices,
} from './membership.controller.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { authenticate } from '../../middlewares/authentication.middleware.js';
import { authorize } from '../../middlewares/authorization.middleware.js';
import { UserRole } from '../../generated/prisma/enums.js';

export const membershipRouter = Router();

membershipRouter.use(authenticate);

membershipRouter.get(
  '/',
  authorize(UserRole.ADMIN),
  validate(ListMembershipsSchema),
  findAll,
);
membershipRouter.get('/me', authorize(UserRole.MEMBER), getMe);
membershipRouter.get(
  '/member/:memberId',
  authorize(UserRole.ADMIN),
  validate(GetMembershipByMemberIdRequestSchema),
  findByMemberId,
);
membershipRouter.get(
  '/:id',
  authorize(UserRole.ADMIN),
  validate(GetMembershipByIdRequestSchema),
  findOne,
);
membershipRouter.post(
  '/send-batch-expiration-notices',
  authorize(UserRole.ADMIN),
  validate(SendBatchExpirationNoticesSchema),
  sendBatchExpirationNotices,
);
membershipRouter.post(
  '/:id/send-expiration-notice',
  authorize(UserRole.ADMIN),
  validate(SendExpirationNoticeRequestSchema),
  sendExpirationNotice,
);
membershipRouter.post(
  '/',
  authorize(UserRole.ADMIN),
  validate(CreateMembershipSchema),
  create,
);
membershipRouter.patch(
  '/:id',
  authorize(UserRole.ADMIN),
  validate(UpdateMembershipSchema),
  update,
);
membershipRouter.delete(
  '/:id',
  authorize(UserRole.ADMIN),
  validate(DeleteMembershipRequestSchema),
  remove,
);

membershipRouter.use('/:membershipId/payments', membershipPaymentRouter);
