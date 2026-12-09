import { Router } from 'express';
import { authController } from '../../shared/instances.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { authLimiter } from '../../middlewares/rateLimit.middleware.js';
import { ActivateAccountSchema, LoginSchema } from './auth.schemas.js';

export const authRouter = Router();

authRouter.use(authLimiter);

authRouter.post('/login', validate(LoginSchema), authController.login);
authRouter.post('/activate-account', validate(ActivateAccountSchema), authController.activateAccount);

