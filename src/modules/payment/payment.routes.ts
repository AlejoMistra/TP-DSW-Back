import { Router } from 'express';
import {
  findAll,
  findOne,
  getMe,
  getMyPaymentStatus,
  create,
  update,
  remove,
  createCheckoutOrder,
  handleWebhook,
} from './payment.controller.js';
import {
  CreatePaymentSchema,
  GetPaymentByIdRequestSchema,
  UpdatePaymentSchema,
  DeletePaymentRequestSchema,
  PaymentQuerySchema,
  CreateCheckoutOrderSchema,
} from './payment.schemas.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { authenticate } from '../../middlewares/authentication.middleware.js';
import { authorize } from '../../middlewares/authorization.middleware.js';
import { checkoutLimiter } from '../../middlewares/rateLimit.middleware.js';
import { UserRole } from '../../generated/prisma/enums.js';

export const paymentRouter = Router();

paymentRouter.post('/webhook', handleWebhook);

paymentRouter.use(authenticate);

paymentRouter.get('/', authorize(UserRole.ADMIN), validate(PaymentQuerySchema), findAll);
paymentRouter.get('/me', authorize(UserRole.MEMBER), getMe);
paymentRouter.get('/me/:id/status', authorize(UserRole.MEMBER), validate(GetPaymentByIdRequestSchema), getMyPaymentStatus);
paymentRouter.get('/:id', authorize(UserRole.ADMIN), validate(GetPaymentByIdRequestSchema), findOne);
paymentRouter.post('/', authorize(UserRole.ADMIN), validate(CreatePaymentSchema), create);
paymentRouter.patch('/:id', authorize(UserRole.ADMIN), validate(UpdatePaymentSchema), update);
paymentRouter.delete('/:id', authorize(UserRole.ADMIN), validate(DeletePaymentRequestSchema), remove);
paymentRouter.post(
  '/checkout-order',
  checkoutLimiter,
  authorize(UserRole.MEMBER),
  validate(CreateCheckoutOrderSchema),
  createCheckoutOrder,
);


export const membershipPaymentRouter = Router({ mergeParams: true });

membershipPaymentRouter.use(authenticate);

membershipPaymentRouter.get('/', authorize(UserRole.ADMIN), findAll);
membershipPaymentRouter.post('/', authorize(UserRole.ADMIN), validate(CreatePaymentSchema), create);

