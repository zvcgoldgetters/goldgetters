import { describe, expect, it } from 'vitest';
import { createMediaStorage } from './s3Storage';

const settings = {
  ['S3_ENABLED']: 'true',
  ['S3_BUCKET']: 'test-bucket',
  ['S3_REGION']: 'test-region',
  ['S3_ACCESS_KEY_ID']: 'test-key',
  ['S3_SECRET_ACCESS_KEY']: 'test-secret',
};

describe('media storage configuration', () => {
  it('leaves local storage in place while keeping storage fields in schema when disabled', async () => {
    await Promise.all(
      [{}, { ['S3_ENABLED']: 'false' }].map(async (env) => {
        const plugin = createMediaStorage(env);
        expect(plugin).toBeDefined();
        const config = await plugin({
          collections: [{ slug: 'media', upload: {}, fields: [] }],
        } as never);
        expect(config.collections?.[0].upload).toEqual({});
        const fieldNames = config.collections?.[0].fields
          .map((field) => ('name' in field ? field.name : undefined))
          .filter(Boolean);
        expect(fieldNames).toContain('_objectKey');
        expect(fieldNames).toContain('prefix');
      }),
    );
  });

  it('fails closed on invalid or incomplete configuration', () => {
    expect(() => createMediaStorage({ ['S3_ENABLED']: 'yes' })).toThrow();
    Object.keys(settings)
      .filter((name) => name !== 'S3_ENABLED')
      .forEach((name) => {
        expect(() => createMediaStorage({ ...settings, [name]: '' })).toThrow();
      });
    expect(() =>
      createMediaStorage({
        ...settings,
        ['S3_ENDPOINT']: 'http://example.com',
      }),
    ).toThrow();
    expect(() =>
      createMediaStorage({
        ...settings,
        ['S3_ENDPOINT']: 'https://user:pass@example.com',
      }),
    ).toThrow();
  });

  it('configures media through Payload access control and inserts storage fields', async () => {
    const plugin = createMediaStorage(settings);
    expect(plugin).toBeDefined();
    const read = () => false;
    const config = await plugin({
      collections: [
        { slug: 'media', upload: true, fields: [], access: { read } },
      ],
    } as never);
    expect(config.collections?.[0].upload).toMatchObject({
      disableLocalStorage: true,
      handlers: [expect.any(Function)],
    });
    expect(config.collections?.[0].access?.read).toBe(read);
    const fieldNames = config.collections?.[0].fields
      .map((field) => ('name' in field ? field.name : undefined))
      .filter(Boolean);
    expect(fieldNames).toContain('_objectKey');
    expect(fieldNames).toContain('prefix');
  });
});
