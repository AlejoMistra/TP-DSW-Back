import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { TooManyRequestsError } from '../utils/errors.js';

const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const DEFAULT_API_LIMIT = 100;
const DEFAULT_AUTH_LIMIT = 10;
const DEFAULT_CHECKOUT_LIMIT = 20;

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface CreateRateLimiterOptions {
  windowMs: number;
  limit: number;
  message: string;
  skipInNonProduction?: boolean;
}

export function createRateLimiter({
  windowMs,
  limit,
  message,
  skipInNonProduction = true,
}: CreateRateLimiterOptions): RateLimitRequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: skipInNonProduction
      ? () => process.env.NODE_ENV !== 'production'
      : undefined,
    handler: (_req, _res, next) => {
      next(new TooManyRequestsError(message));
    },
  });
}

const windowMs = parsePositiveInt(
  process.env.RATE_LIMIT_WINDOW_MS,
  DEFAULT_WINDOW_MS,
);

export const apiLimiter = createRateLimiter({
  windowMs,
  limit: parsePositiveInt(process.env.RATE_LIMIT_MAX, DEFAULT_API_LIMIT),
  message: 'Demasiadas solicitudes, por favor intentá de nuevo más tarde',
});

export const authLimiter = createRateLimiter({
  windowMs,
  limit: parsePositiveInt(process.env.AUTH_RATE_LIMIT_MAX, DEFAULT_AUTH_LIMIT),
  message:
    'Demasiados intentos de autenticación, por favor intentá de nuevo más tarde',
});

export const checkoutLimiter = createRateLimiter({
  windowMs,
  limit: parsePositiveInt(
    process.env.CHECKOUT_RATE_LIMIT_MAX,
    DEFAULT_CHECKOUT_LIMIT,
  ),
  message: 'Demasiadas solicitudes de pago, por favor intentá de nuevo más tarde',
});
