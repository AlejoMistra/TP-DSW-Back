import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WebhookSignatureValidator } from 'mercadopago';
import { MercadoPagoService } from './mercadopago.service.js';

describe('MercadoPagoService.validateWebhookSignature', () => {
  const originalSecret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  let service: MercadoPagoService;

  beforeEach(() => {
    vi.restoreAllMocks();
    service = new MercadoPagoService({ accessToken: 'TEST-TOKEN' });
  });

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.MERCADO_PAGO_WEBHOOK_SECRET;
    } else {
      process.env.MERCADO_PAGO_WEBHOOK_SECRET = originalSecret;
    }
  });

  it('fails closed (returns false) when MERCADO_PAGO_WEBHOOK_SECRET is unset', () => {
    delete process.env.MERCADO_PAGO_WEBHOOK_SECRET;

    const result = service.validateWebhookSignature({
      xSignature: 'ts=123,v1=abc',
      xRequestId: 'req-1',
      dataId: 'ORD_1',
    });

    expect(result).toBe(false);
  });

  it('fails closed (returns false) when MERCADO_PAGO_WEBHOOK_SECRET is blank whitespace', () => {
    process.env.MERCADO_PAGO_WEBHOOK_SECRET = '   ';

    const result = service.validateWebhookSignature({
      xSignature: 'ts=123,v1=abc',
      xRequestId: 'req-1',
      dataId: 'ORD_1',
    });

    expect(result).toBe(false);
  });

  it('returns true when secret is configured and signature validator succeeds', () => {
    process.env.MERCADO_PAGO_WEBHOOK_SECRET = 'super-secret';
    const validateSpy = vi
      .spyOn(WebhookSignatureValidator, 'validate')
      .mockImplementation(() => undefined);

    const result = service.validateWebhookSignature({
      xSignature: 'ts=123,v1=valid',
      xRequestId: 'req-1',
      dataId: 'ORD_1',
    });

    expect(result).toBe(true);
    expect(validateSpy).toHaveBeenCalledWith({
      xSignature: 'ts=123,v1=valid',
      xRequestId: 'req-1',
      dataId: 'ORD_1',
      secret: 'super-secret',
    });
  });

  it('returns false when signature validator throws', () => {
    process.env.MERCADO_PAGO_WEBHOOK_SECRET = 'super-secret';
    vi.spyOn(WebhookSignatureValidator, 'validate').mockImplementation(() => {
      throw new Error('Invalid signature');
    });

    const result = service.validateWebhookSignature({
      xSignature: 'ts=123,v1=bad',
      xRequestId: 'req-1',
      dataId: 'ORD_1',
    });

    expect(result).toBe(false);
  });
});
