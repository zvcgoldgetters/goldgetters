import { describe, expect, it } from 'vitest';
import { createMediaStorage } from './s3Storage';
import { Media } from './collections/Media';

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

  it('keeps native Payload image sizes when S3 storage is enabled', async () => {
    const mediaUpload = Media.upload;
    if (!mediaUpload || typeof mediaUpload !== 'object') {
      throw new Error(
        'Expected the media collection to be an upload collection',
      );
    }
    const imageSizes = mediaUpload.imageSizes;
    expect(imageSizes).toEqual([
      {
        name: 'w480',
        width: 480,
        height: undefined,
        withoutEnlargement: true,
        formatOptions: { format: 'webp', options: { quality: 80 } },
      },
      {
        name: 'w960',
        width: 960,
        height: undefined,
        withoutEnlargement: true,
        formatOptions: { format: 'webp', options: { quality: 80 } },
      },
      {
        name: 'w1600',
        width: 1600,
        height: undefined,
        withoutEnlargement: true,
        formatOptions: { format: 'webp', options: { quality: 80 } },
      },
    ]);
    const plugin = createMediaStorage(settings);
    const config = await plugin({
      collections: [
        { slug: 'media', upload: { imageSizes }, fields: [], access: {} },
      ],
    } as never);

    expect(config.collections?.[0].upload).toMatchObject({
      disableLocalStorage: true,
      imageSizes,
    });
    expect(mediaUpload).toMatchObject({ crop: false, focalPoint: false });
  });
});
