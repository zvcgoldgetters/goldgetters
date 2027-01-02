import { beforeEach, describe, expect, it, vi } from 'vitest';

const getCloudflareContext = vi.hoisted(() => vi.fn());

vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext }));

describe('request Payload config selection', () => {
  beforeEach(() => {
    vi.stubEnv('PAYLOAD_SECRET', 'synthetic-request-config-secret');
    vi.stubEnv('DATABASE_URL', 'libsql://synthetic-example.turso.io');
    vi.stubEnv('DATABASE_AUTH_TOKEN', 'synthetic-database-token');
    vi.stubEnv('S3_ENABLED', 'false');
    getCloudflareContext.mockReset();
  });

  it('uses the same variable names from request-scoped Worker bindings', async () => {
    getCloudflareContext.mockReturnValue({
      env: {
        /* eslint-disable @typescript-eslint/naming-convention */
        PAYLOAD_SECRET: 'synthetic-worker-payload-secret',
        DATABASE_URL: 'libsql://worker-example.turso.io',
        DATABASE_AUTH_TOKEN: 'synthetic-worker-database-token',
        S3_ENABLED: 'false',
        /* eslint-enable @typescript-eslint/naming-convention */
      },
    });
    const { getRequestPayloadConfig } = await import('./requestPayloadConfig');

    await expect(getRequestPayloadConfig()).resolves.toMatchObject({
      db: { name: 'sqlite' },
    });
    expect(getCloudflareContext).toHaveBeenCalledWith();
  });

  it('does not silently fall back to Node config when Worker env is invalid', async () => {
    getCloudflareContext.mockReturnValue({
      env: {
        /* eslint-disable @typescript-eslint/naming-convention */
        PAYLOAD_SECRET: 'synthetic-worker-payload-secret',
        DATABASE_URL: 'file:./payload.db',
        S3_ENABLED: 'false',
        /* eslint-enable @typescript-eslint/naming-convention */
      },
    });
    const { getRequestPayloadConfig } = await import('./requestPayloadConfig');

    await expect(getRequestPayloadConfig()).rejects.toThrow(
      'Workers require DATABASE_URL to use libsql:// or https://',
    );
  });

  it('falls back to Node process env when no Cloudflare context is active', async () => {
    vi.stubEnv('DATABASE_URL', 'file:./payload.db');
    getCloudflareContext.mockImplementation(() => {
      throw new Error('getCloudflareContext called without active context');
    });
    const { getRequestPayloadConfig } = await import('./requestPayloadConfig');

    await expect(getRequestPayloadConfig()).resolves.toMatchObject({
      db: { name: 'sqlite' },
    });
    expect(getCloudflareContext).toHaveBeenCalledWith();
  });

  it('rethrows when a Cloudflare Worker context property exists but fails', async () => {
    const symbol = Symbol.for('__cloudflare-context__');
    // eslint-disable-next-line functional/immutable-data -- mirror OpenNext init.js defining the context getter
    Object.defineProperty(globalThis, symbol, {
      configurable: true,
      get: () => undefined,
    });
    try {
      getCloudflareContext.mockImplementation(() => {
        throw new Error('Worker context unavailable');
      });
      const { getRequestPayloadConfig } =
        await import('./requestPayloadConfig');

      await expect(getRequestPayloadConfig()).rejects.toThrow(
        'Worker context unavailable',
      );
    } finally {
      Reflect.deleteProperty(globalThis, symbol);
    }
  });
});
