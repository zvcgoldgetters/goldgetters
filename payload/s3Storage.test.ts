import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { applyPrivateMediaResponseHeaders } from './media/privateMediaResponseHeaders';
import { createMediaStorage } from './s3Storage';
import { Media } from './collections/Media';

const settings = {
  ['S3_ENABLED']: 'true',
  ['S3_BUCKET']: 'test-bucket',
  ['S3_REGION']: 'test-region',
  ['S3_ACCESS_KEY_ID']: 'test-key',
  ['S3_SECRET_ACCESS_KEY']: 'test-secret',
};

type S3StaticHandler = (
  req: {
    headers: Headers;
    payload: { logger: { error: (error: unknown) => void } };
  },
  args: {
    doc: Record<string, unknown>;
    params: { collection: string; filename: string };
  },
) => Promise<Response>;

type CreateS3Adapter = (options: {
  bucket: string;
  config: Record<string, never>;
  getStorageClient: () => unknown;
  signedDownloads: false;
}) => (args: {
  collection: {
    fields: unknown[];
    slug: string;
    upload: { modifyResponseHeaders: typeof applyPrivateMediaResponseHeaders };
  };
}) => { staticHandler: S3StaticHandler };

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
        fit: 'inside',
        withoutEnlargement: true,
        formatOptions: { format: 'webp', options: { quality: 80 } },
      },
      {
        name: 'w960',
        width: 960,
        height: undefined,
        fit: 'inside',
        withoutEnlargement: true,
        formatOptions: { format: 'webp', options: { quality: 80 } },
      },
      {
        name: 'w1600',
        width: 1600,
        height: undefined,
        fit: 'inside',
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
    expect(mediaUpload).toMatchObject({ crop: false, focalPoint: true });
  });

  it.each([
    { headers: new Headers(), status: 200 },
    { headers: new Headers({ range: 'bytes=0-1' }), status: 206 },
    {
      headers: new Headers({ ['if-none-match']: '"synthetic-etag"' }),
      status: 304,
    },
  ])(
    'prevents caching S3 file responses with status $status',
    async ({ headers, status }) => {
      const { createS3Adapter } =
        (await import('../node_modules/@payloadcms/storage-s3/dist/adapter.js')) as unknown as {
          createS3Adapter: CreateS3Adapter;
        };
      const adapter = createS3Adapter({
        bucket: 'synthetic-bucket',
        config: {},
        getStorageClient: () => ({
          getObject: () =>
            Promise.resolve({ ['Body']: Readable.from(['synthetic']) }),
          headObject: () =>
            Promise.resolve({
              ['ContentLength']: 9,
              ['ContentType']: 'image/webp',
              ['ETag']: '"synthetic-etag"',
            }),
        }),
        signedDownloads: false,
      })({
        collection: {
          fields: [],
          slug: 'media',
          upload: { modifyResponseHeaders: applyPrivateMediaResponseHeaders },
        },
      });
      const response = await adapter.staticHandler(
        {
          headers,
          payload: { logger: { error: () => undefined } },
        },
        {
          doc: { id: 'synthetic-media' },
          params: { collection: 'media', filename: 'w480_synthetic.webp' },
        },
      );

      expect(response.status).toBe(status);
      expect(response.headers.get('cache-control')).toBe(
        'private, no-store, max-age=0',
      );
      expect(response.headers.get('cdn-cache-control')).toBe('no-store');
      expect(response.headers.get('surrogate-control')).toBe('no-store');
    },
  );
});
