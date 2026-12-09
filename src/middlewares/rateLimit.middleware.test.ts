import express from 'express';
import supertest from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { errorHandler } from './errorHandler.middleware.js';
import { createRateLimiter } from './rateLimit.middleware.js';

function buildTestApp(skipInNonProduction: boolean, limit = 2) {
  const testApp = express();
  const limiter = createRateLimiter({
    windowMs: 60_000,
    limit,
    message: 'Demasiadas solicitudes de prueba',
    skipInNonProduction,
  });

  testApp.get('/test', limiter, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  testApp.use(errorHandler);

  return testApp;
}

describe('rateLimit.middleware', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('permite solicitudes dentro del límite y envía headers estándar draft-8', async () => {
    const testApp = buildTestApp(false, 2);

    const res = await supertest(testApp).get('/test');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers['ratelimit']).toBeDefined();
    expect(res.headers['ratelimit-policy']).toBeDefined();
    expect(res.headers['x-ratelimit-limit']).toBeUndefined();
  });

  it('responde 429 con formato ApiErrorResponse al exceder el límite', async () => {
    const testApp = buildTestApp(false, 2);

    await supertest(testApp).get('/test').expect(200);
    await supertest(testApp).get('/test').expect(200);

    const blocked = await supertest(testApp).get('/test');

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message: 'Demasiadas solicitudes de prueba',
      details: null,
    });
  });

  it('omite el rate limiting cuando NODE_ENV no es production', async () => {
    process.env.NODE_ENV = 'development';
    const testApp = buildTestApp(true, 1);

    await supertest(testApp).get('/test').expect(200);
    await supertest(testApp).get('/test').expect(200);
    await supertest(testApp).get('/test').expect(200);
  });

  it('aplica el rate limiting cuando NODE_ENV es production', async () => {
    process.env.NODE_ENV = 'production';
    const testApp = buildTestApp(true, 1);

    await supertest(testApp).get('/test').expect(200);

    const blocked = await supertest(testApp).get('/test');
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
  });
});
