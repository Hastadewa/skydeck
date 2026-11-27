import { describe, expect, it } from 'vitest';
import { createDomainHealthChecker } from './health.js';

describe('createDomainHealthChecker', () => {
  const now = () => new Date('2026-11-27T02:00:00.000Z');

  it('menandai inactive_dns bila DNS gagal di-resolve', async () => {
    const check = createDomainHealthChecker({
      resolveHost: async () => {
        throw Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' });
      },
      now,
    });

    const result = await check('farmasyn.com');
    expect(result).toMatchObject({
      host: 'farmasyn.com',
      state: 'inactive_dns',
      statusCode: null,
    });
    expect(result.message).toMatch(/tidak aktif/i);
  });

  it('menandai active untuk respon HTTP 200', async () => {
    const check = createDomainHealthChecker({
      resolveHost: async () => ({ address: '1.2.3.4' }),
      fetchFn: async () => new Response(null, { status: 200 }),
      now,
    });

    const result = await check('tumbuh.hastadewa.my.id');
    expect(result).toMatchObject({
      host: 'tumbuh.hastadewa.my.id',
      state: 'active',
      statusCode: 200,
    });
  });

  it('menandai http_error untuk respon HTTP 526', async () => {
    const check = createDomainHealthChecker({
      resolveHost: async () => ({ address: '1.2.3.4' }),
      fetchFn: async () => new Response(null, { status: 526 }),
      now,
    });

    const result = await check('hastadewa.my.id');
    expect(result).toMatchObject({
      host: 'hastadewa.my.id',
      state: 'http_error',
      statusCode: 526,
    });
  });
});
