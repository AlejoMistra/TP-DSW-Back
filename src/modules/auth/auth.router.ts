import { Router } from 'express';
import { authController } from '../../shared/instances.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { authLimiter } from '../../middlewares/rateLimit.middleware.js';
import { authenticate } from '../../middlewares/authentication.middleware.js';
import { ActivateAccountSchema, LoginSchema } from './auth.schemas.js';

export const authRouter = Router();

authRouter.post(
  '/login',
  authLimiter,
  validate(LoginSchema),
  authController.login,
);

authRouter.get('/me', authenticate, authController.me);

authRouter.post(
  '/activate-account',
  authLimiter,
  authenticate,
  validate(ActivateAccountSchema),
  authController.activateAccount,
);


