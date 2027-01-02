import { describe, expect, it } from 'vitest';
import { createPayloadRuntimeConfig } from './createPayloadRuntimeConfig';

const baseEnv = {
  /* eslint-disable @typescript-eslint/naming-convention */
  NODE_ENV: 'test' as const,
  PAYLOAD_SECRET: 'synthetic-runtime-config-secret',
  DATABASE_URL: 'libsql://synthetic-example.turso.io',
  DATABASE_AUTH_TOKEN: 'synthetic-database-token',
  S3_ENABLED: 'false',
  /* eslint-enable @typescript-eslint/naming-convention */
};

function overrideEnv(
  env: NodeJS.ProcessEnv,
  name: string,
  value: string,
): NodeJS.ProcessEnv {
  return { ...env, [name]: value };
}

describe('shared Payload runtime config', () => {
  it('uses the common Turso environment names in the Worker runtime', async () => {
    const config = await createPayloadRuntimeConfig(baseEnv, true);

    expect(config.db.name).toBe('sqlite');
    expect(config.collections.map(({ slug }) => slug)).toContain('media');
    expect(config.collections.map(({ slug }) => slug)).toContain(
      'source-records',
    );
  });

  it('rejects local SQLite file URLs on Workers', async () => {
    await expect(
      createPayloadRuntimeConfig(
        overrideEnv(baseEnv, 'DATABASE_URL', 'file:./payload.db'),
        true,
      ),
    ).rejects.toThrow(
      'Workers require DATABASE_URL to use libsql:// or https://',
    );
  });

  it('uses the same config factory for Node deployments', async () => {
    const config = await createPayloadRuntimeConfig(
      overrideEnv(baseEnv, 'DATABASE_URL', 'file:./payload.db'),
    );

    expect(config.db.name).toBe('sqlite');
  });

  it('rejects invalid S3 configuration before constructing the storage plugin', async () => {
    await expect(
      createPayloadRuntimeConfig({
        ...baseEnv,
        ['S3_ENABLED']: 'true',
        ['S3_BUCKET']: 'synthetic-media',
      }),
    ).rejects.toThrow(
      'S3 storage requires a bucket, region, access key, and secret key',
    );
  });

  it('keeps the common image processor platform-neutral', async () => {
    const { jsquashSharp } = await import('../media/jsquashSharp');
    expect(jsquashSharp).toBeTypeOf('function');
  });
});
