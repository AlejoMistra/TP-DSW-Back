import { describe, it, expect } from 'vitest';
import { DEV_JWT_SECRET_FALLBACK, getJwtSecret } from './constants.js';

describe('JWT_SECRET configuration (getJwtSecret)', () => {
  it('devuelve el fallback de desarrollo en development/test si JWT_SECRET no está definido', () => {
    expect(getJwtSecret({ NODE_ENV: 'development' })).toBe(
      DEV_JWT_SECRET_FALLBACK,
    );
    expect(getJwtSecret({ NODE_ENV: 'test', JWT_SECRET: '' })).toBe(
      DEV_JWT_SECRET_FALLBACK,
    );
  });

  it('devuelve el valor configurado en development si se provee JWT_SECRET', () => {
    expect(
      getJwtSecret({ NODE_ENV: 'development', JWT_SECRET: '  local_secret  ' }),
    ).toBe('local_secret');
  });

  it('lanza error fail-fast en producción si JWT_SECRET falta o está vacío', () => {
    expect(() => getJwtSecret({ NODE_ENV: 'production' })).toThrowError(
      /JWT_SECRET is required in production/,
    );
    expect(() =>
      getJwtSecret({ NODE_ENV: 'production', JWT_SECRET: '   ' }),
    ).toThrowError(/JWT_SECRET is required in production/);
  });

  it('lanza error fail-fast en producción si JWT_SECRET coincide con el fallback de desarrollo', () => {
    expect(() =>
      getJwtSecret({
        NODE_ENV: 'production',
        JWT_SECRET: DEV_JWT_SECRET_FALLBACK,
      }),
    ).toThrowError(/cannot use the development fallback/);
  });

  it('acepta un JWT_SECRET válido en producción', () => {
    expect(
      getJwtSecret({
        NODE_ENV: 'production',
        JWT_SECRET: 'prod_strong_secret_value_12345',
      }),
    ).toBe('prod_strong_secret_value_12345');
  });
});
