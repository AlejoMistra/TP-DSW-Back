import { MercadoPagoConfig } from 'mercadopago';

const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;

if (!accessToken && process.env.NODE_ENV !== 'test') {
  console.warn(
    '[MercadoPago] Advertencia: MERCADO_PAGO_ACCESS_TOKEN no configurado.',
  );
}

export const mpConfig = new MercadoPagoConfig({
  accessToken: accessToken || 'TEST_DUMMY_TOKEN',
  options: { timeout: 7000 },
});
