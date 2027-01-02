import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import {
  applyPrivateMediaResponseHeaders,
  isPublicMediaVariant,
  REVALIDATED_MEDIA_CACHE_CONTROL,
  REVALIDATED_MEDIA_CDN_CACHE_CONTROL,
  REVALIDATED_MEDIA_SURROGATE_CONTROL,
} from './media/privateMediaResponseHeaders';
import { createMediaStorage, wrapMediaStaticHandler } from './s3Storage';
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

  it('recognizes only generated image variants as publicly cacheable', () => {
    const imageDoc = {
      id: 'synthetic-media',
      mimeType: 'image/jpeg',
      sizes: {
        w480: { filename: 'photo-480.webp' },
        w960: { filename: 'photo-960.webp' },
        w1600: { filename: 'photo-1600.webp' },
      },
    };
    expect(
      isPublicMediaVariant({ doc: imageDoc, filename: 'photo-480.webp' }),
    ).toBe(true);
    expect(
      isPublicMediaVariant({ doc: imageDoc, filename: 'photo-960.webp' }),
    ).toBe(true);
    expect(
      isPublicMediaVariant({ doc: imageDoc, filename: 'photo-1600.webp' }),
    ).toBe(true);
    expect(
      isPublicMediaVariant({ doc: imageDoc, filename: 'photo-original.jpg' }),
    ).toBe(false);
    expect(
      isPublicMediaVariant({
        doc: { ...imageDoc, mimeType: 'application/pdf' },
        filename: 'photo-480.webp',
      }),
    ).toBe(false);
    expect(
      isPublicMediaVariant({ doc: null, filename: 'photo-480.webp' }),
    ).toBe(false);
    expect(isPublicMediaVariant({ doc: imageDoc, filename: '' })).toBe(false);
  });

  it.each([
    { status: 200, expectedBody: 'bytes' },
    { status: 206, expectedBody: 'bytes' },
    { status: 304, expectedBody: null },
  ])(
    'sets conditional revalidation headers and preserves ETag for anonymous $status responses serving a published resized image variant',
    async ({ status, expectedBody }) => {
      const baseHeaders = applyPrivateMediaResponseHeaders({
        headers: new Headers([
          ['content-type', 'image/webp'],
          ['etag', '"synthetic-etag"'],
        ]),
      });
      const wrapped = wrapMediaStaticHandler(() =>
        Promise.resolve(
          new Response(expectedBody, {
            headers: baseHeaders,
            status,
          }),
        ),
      );
      const response = await wrapped(
        { headers: new Headers(), user: null } as never,
        {
          doc: {
            id: 'synthetic-media',
            mimeType: 'image/jpeg',
            sizes: { w960: { filename: 'photo-960.webp' } },
          },
          params: { collection: 'media', filename: 'photo-960.webp' },
        } as never,
      );
      if (!(response instanceof Response)) {
        throw new Error('Expected a Response from wrapMediaStaticHandler');
      }

      expect(response.status).toBe(status);
      expect(response.headers.get('cache-control')).toBe(
        REVALIDATED_MEDIA_CACHE_CONTROL,
      );
      expect(response.headers.get('cdn-cache-control')).toBe(
        REVALIDATED_MEDIA_CDN_CACHE_CONTROL,
      );
      expect(response.headers.get('surrogate-control')).toBe(
        REVALIDATED_MEDIA_SURROGATE_CONTROL,
      );
      expect(response.headers.get('etag')).toBe('"synthetic-etag"');
    },
  );

  it('returns 304 without reading object bytes when If-None-Match matches an anonymous published variant', async () => {
    const httpOk = 200;
    const httpNotModified = 304;
    const { createS3Adapter } =
      (await import('../node_modules/@payloadcms/storage-s3/dist/adapter.js')) as unknown as {
        createS3Adapter: CreateS3Adapter;
      };
    const getObject = vi.fn(() =>
      Promise.resolve({ ['Body']: Readable.from(['synthetic']) }),
    );
    const adapter = createS3Adapter({
      bucket: 'synthetic-bucket',
      config: {},
      getStorageClient: () => ({
        getObject,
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
    const wrapped = wrapMediaStaticHandler(adapter.staticHandler);
    const args = {
      doc: {
        id: 'synthetic-media',
        mimeType: 'image/jpeg',
        sizes: { w480: { filename: 'w480_synthetic.webp' } },
      },
      params: { collection: 'media', filename: 'w480_synthetic.webp' },
    };

    const initial = await wrapped(
      {
        headers: new Headers(),
        payload: { logger: { error: () => undefined } },
        user: null,
      } as never,
      args,
    );
    if (!(initial instanceof Response)) {
      throw new Error('Expected a Response from wrapMediaStaticHandler');
    }
    expect(initial.status).toBe(httpOk);
    expect(initial.headers.get('cache-control')).toBe('private, no-cache');
    expect(initial.headers.get('cdn-cache-control')).toBe('private, no-store');
    expect(initial.headers.get('surrogate-control')).toBe('no-store');
    expect(initial.headers.get('etag')).toBe('"synthetic-etag"');
    expect(await initial.text()).toBe('synthetic');
    expect(getObject).toHaveBeenCalledTimes(1);

    const revalidated = await wrapped(
      {
        headers: new Headers({ ['if-none-match']: '"synthetic-etag"' }),
        payload: { logger: { error: () => undefined } },
        user: null,
      } as never,
      args,
    );
    if (!(revalidated instanceof Response)) {
      throw new Error('Expected a Response from wrapMediaStaticHandler');
    }
    expect(revalidated.status).toBe(httpNotModified);
    expect(revalidated.headers.get('cache-control')).toBe('private, no-cache');
    expect(revalidated.headers.get('cdn-cache-control')).toBe(
      'private, no-store',
    );
    expect(revalidated.headers.get('surrogate-control')).toBe('no-store');
    expect(revalidated.headers.get('etag')).toBe('"synthetic-etag"');
    expect(await revalidated.text()).toBe('');
    expect(getObject).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      label: 'original upload filename',
      filename: 'photo-original.jpg',
      mimeType: 'image/jpeg',
      user: null,
      authorization: undefined,
      status: 200,
    },
    {
      label: 'non-image mimeType',
      filename: 'doc-480.webp',
      mimeType: 'application/pdf',
      user: null,
      authorization: undefined,
      status: 200,
    },
    {
      label: 'authenticated editorial session',
      filename: 'photo-480.webp',
      mimeType: 'image/jpeg',
      user: { id: 1, roles: ['editor'] },
      authorization: undefined,
      status: 200,
    },
    {
      label: 'authorization header present',
      filename: 'photo-480.webp',
      mimeType: 'image/jpeg',
      user: null,
      authorization: 'Bearer synthetic-token',
      status: 200,
    },
    {
      label: 'error response status',
      filename: 'photo-480.webp',
      mimeType: 'image/jpeg',
      user: null,
      authorization: undefined,
      status: 403,
    },
  ])(
    'preserves private no-store headers for $label',
    async ({ filename, mimeType, user, authorization, status }) => {
      const baseHeaders = applyPrivateMediaResponseHeaders({
        headers: new Headers(),
      });
      const reqHeaders = new Headers();
      if (authorization) {
        reqHeaders.set('authorization', authorization);
      }
      const wrapped = wrapMediaStaticHandler(() =>
        Promise.resolve(new Response('body', { headers: baseHeaders, status })),
      );
      const response = await wrapped(
        { headers: reqHeaders, user } as never,
        {
          doc: {
            id: 'synthetic-media',
            mimeType,
            sizes: { w480: { filename: 'photo-480.webp' } },
          },
          params: { collection: 'media', filename },
        } as never,
      );
      if (!(response instanceof Response)) {
        throw new Error('Expected a Response from wrapMediaStaticHandler');
      }

      expect(response.status).toBe(status);
      expect(response.headers.get('cache-control')).toBe(
        'private, no-store, max-age=0',
      );
      expect(response.headers.get('cdn-cache-control')).toBe('no-store');
      expect(response.headers.get('surrogate-control')).toBe('no-store');
    },
  );

  it.each([
    {
      label: '404 missing object (NoSuchKey)',
      reqHeaders: new Headers(),
      getStorageClient: () => ({
        getObject: () => Promise.resolve({ ['Body']: undefined }),
        headObject: () =>
          Promise.reject(
            Object.assign(new Error('missing'), { name: 'NoSuchKey' }),
          ),
      }),
      expectedStatus: 404,
    },
    {
      label: '404 empty object body',
      reqHeaders: new Headers(),
      getStorageClient: () => ({
        getObject: () => Promise.resolve({ ['Body']: undefined }),
        headObject: () =>
          Promise.resolve({
            ['ContentLength']: 9,
            ['ContentType']: 'image/webp',
            ['ETag']: '"synthetic-etag"',
          }),
      }),
      expectedStatus: 404,
    },
    {
      label: '416 invalid range request',
      reqHeaders: new Headers({ range: 'bytes=999-1000' }),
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
      expectedStatus: 416,
    },
    {
      label: '500 missing content length',
      reqHeaders: new Headers(),
      getStorageClient: () => ({
        getObject: () =>
          Promise.resolve({ ['Body']: Readable.from(['synthetic']) }),
        headObject: () =>
          Promise.resolve({
            ['ContentLength']: 0,
            ['ContentType']: 'image/webp',
          }),
      }),
      expectedStatus: 500,
    },
    {
      label: '500 storage failure',
      reqHeaders: new Headers(),
      getStorageClient: () => ({
        getObject: () => Promise.reject(new Error('storage boom')),
        headObject: () => Promise.reject(new Error('storage boom')),
      }),
      expectedStatus: 500,
    },
  ])(
    'applies fail-closed private no-store headers to adapter error path: $label',
    async ({ reqHeaders, getStorageClient, expectedStatus }) => {
      const { createS3Adapter } =
        (await import('../node_modules/@payloadcms/storage-s3/dist/adapter.js')) as unknown as {
          createS3Adapter: CreateS3Adapter;
        };
      const adapter = createS3Adapter({
        bucket: 'synthetic-bucket',
        config: {},
        getStorageClient,
        signedDownloads: false,
      })({
        collection: {
          fields: [],
          slug: 'media',
          upload: { modifyResponseHeaders: applyPrivateMediaResponseHeaders },
        },
      });
      const wrapped = wrapMediaStaticHandler(adapter.staticHandler);
      const response = await wrapped(
        {
          headers: reqHeaders,
          payload: { logger: { error: () => undefined } },
          user: null,
        } as never,
        {
          doc: {
            id: 'synthetic-media',
            mimeType: 'image/jpeg',
            sizes: { w480: { filename: 'w480_synthetic.webp' } },
          },
          params: { collection: 'media', filename: 'w480_synthetic.webp' },
        } as never,
      );
      if (!(response instanceof Response)) {
        throw new Error('Expected a Response from wrapMediaStaticHandler');
      }

      expect(response.status).toBe(expectedStatus);
      expect(response.headers.get('cache-control')).toBe(
        'private, no-store, max-age=0',
      );
      expect(response.headers.get('cdn-cache-control')).toBe('no-store');
      expect(response.headers.get('surrogate-control')).toBe('no-store');
    },
  );
});
