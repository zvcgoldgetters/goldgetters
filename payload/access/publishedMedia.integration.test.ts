// @vitest-environment node

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPayload, type Access } from 'payload';
import { REST_GET } from '@payloadcms/next/routes';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'goldgetters-published-media-'));
const mediaDirectory = join(directory, 'media');
const testPrefix = randomUUID();
const integrationSetupTimeout = 120_000;
const integrationTestTimeout = 30_000;
const partialResponseStatus = 206;
const deniedResponseStatus = 403;
const successfulResponseStatus = 200;
const unexpectedResponseStatus = 500;

// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>> | undefined;
// eslint-disable-next-line functional/no-let
let getPayloadRoute: ReturnType<typeof REST_GET> | undefined;
// eslint-disable-next-line functional/no-let
let httpServer: Server | undefined;
// eslint-disable-next-line functional/no-let
let httpServerPort: number | undefined;
// eslint-disable-next-line functional/no-let
let networkRouteSlugs: string[][] = [];
// eslint-disable-next-line functional/no-let
let networkMediaReadChecks: {
  filename: string | undefined;
  isReadingStaticFile: boolean | undefined;
}[] = [];

function getTestPayload(): Awaited<ReturnType<typeof getPayload>> {
  if (!payload) {
    throw new Error('Temporary Payload test instance was not initialized');
  }
  return payload;
}

async function syntheticPng() {
  return sharp({
    create: {
      width: 1600,
      height: 1200,
      channels: 3,
      // eslint-disable-next-line id-length
      background: { r: 27, g: 91, b: 143 },
    },
  })
    .png()
    .toBuffer();
}

async function uploadImage(name: string) {
  const data = await syntheticPng();
  return getTestPayload().create({
    collection: 'media',
    data: { alt: name },
    file: { data, mimetype: 'image/png', name, size: data.byteLength },
    overrideAccess: true,
  });
}

function requiredFilename(filename: unknown): string {
  if (typeof filename !== 'string' || filename.length === 0) {
    throw new Error('Synthetic image upload did not produce the expected size');
  }
  return filename;
}

function imageSizeFilename(image: unknown, size: string): string {
  const sizes = propertyValue(image, 'sizes');
  const sizeVariant = propertyValue(sizes, size);
  return requiredFilename(propertyValue(sizeVariant, 'filename'));
}

function propertyValue(data: unknown, property: string): unknown {
  if (typeof data !== 'object' || data === null || !(property in data)) {
    return undefined;
  }
  return (data as Record<string, unknown>)[property];
}

function routeHandler(): ReturnType<typeof REST_GET> {
  if (!getPayloadRoute) {
    throw new Error('Temporary Payload HTTP route was not initialized');
  }
  return getPayloadRoute;
}

async function requestPayloadRoute(
  slug: string[],
  headers = new Headers(),
): Promise<Response> {
  const path = slug.map(encodeURIComponent).join('/');
  return routeHandler()(
    new Request(`http://localhost/api/${path}`, { headers }),
    { params: Promise.resolve({ slug }) },
  );
}

describe('published image file access', () => {
  beforeAll(async () => {
    mkdirSync(mediaDirectory);
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'synthetic-published-media-test-secret');
    vi.stubEnv('S3_ENABLED', 'false');

    execFileSync('npm', ['run', 'migrate'], {
      cwd: repositoryRoot,
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    const resolvedConfig = await config;
    const collections = resolvedConfig.collections.map((collection) => {
      if (
        collection.slug !== 'media' ||
        typeof collection.upload !== 'object'
      ) {
        return collection;
      }
      const readAccess =
        typeof collection.access === 'object'
          ? collection.access.read
          : undefined;
      const trackedRead: Access | undefined =
        typeof readAccess === 'function'
          ? async (args) => {
              const filename = propertyValue(args.data, 'filename');
              networkMediaReadChecks = [
                ...networkMediaReadChecks,
                {
                  filename:
                    args.isReadingStaticFile && typeof filename === 'string'
                      ? filename
                      : undefined,
                  isReadingStaticFile: args.isReadingStaticFile,
                },
              ];
              return readAccess(args);
            }
          : undefined;
      return {
        ...collection,
        access:
          trackedRead && typeof collection.access === 'object'
            ? { ...collection.access, read: trackedRead }
            : collection.access,
        upload: { ...collection.upload, staticDir: mediaDirectory },
      };
    });
    const testConfig = { ...resolvedConfig, collections };
    payload = await getPayload({ config: testConfig });
    getPayloadRoute = REST_GET(testConfig);
    httpServer = createServer((incoming, outgoing) => {
      const rawPath = (incoming.url ?? '/').split('?')[0] ?? '/';
      const apiPath = rawPath.startsWith('/api/')
        ? rawPath.slice('/api/'.length)
        : '';
      const slug = apiPath
        .split('/')
        .filter(Boolean)
        .map((segment) => decodeURIComponent(segment));
      networkRouteSlugs = [...networkRouteSlugs, slug];
      const headers = new Headers();
      Object.entries(incoming.headers).forEach(([name, value]) => {
        if (typeof value === 'string') {
          headers.set(name, value);
        }
      });
      const request = new Request(`http://127.0.0.1${rawPath}`, {
        headers,
        method: incoming.method,
      });
      void routeHandler()(request, { params: Promise.resolve({ slug }) })
        .then(async (response) => {
          outgoing.writeHead(
            response.status,
            Object.fromEntries(response.headers.entries()),
          );
          outgoing.end(Buffer.from(await response.arrayBuffer()));
        })
        .catch(() => {
          outgoing.writeHead(unexpectedResponseStatus);
          outgoing.end();
        });
    });
    await new Promise<void>((resolve, reject) => {
      httpServer?.once('error', reject);
      httpServer?.listen(0, '127.0.0.1', resolve);
    });
    const address = httpServer.address();
    if (typeof address !== 'object' || address === null) {
      throw new Error('Temporary HTTP server did not bind to a TCP port');
    }
    httpServerPort = address.port;
  }, integrationSetupTimeout);

  afterAll(async () => {
    if (httpServer?.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer?.close((error) => (error ? reject(error) : resolve()));
      });
    }
    if (payload) {
      await payload.destroy();
    }
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it(
    'allows only generated variants attached to published News or Albums',
    async () => {
      const testPayload = getTestPayload();
      const newsImage = await uploadImage(`${testPrefix}-news.png`);
      const albumImage = await uploadImage(`${testPrefix}-album.png`);
      const draftImage = await uploadImage(`${testPrefix}-draft.png`);
      const privateImage = await uploadImage(`${testPrefix}-private.png`);
      const pdfBytes = Buffer.from(
        '%PDF-1.4\n1 0 obj\n<<>>\nendobj\nxref\n0 1\n0000000000 65535 f\ntrailer\n<<>>\nstartxref\n0\n%%EOF',
      );
      const privatePdf = await testPayload.create({
        collection: 'media',
        data: { alt: 'Synthetic private PDF' },
        file: {
          data: pdfBytes,
          mimetype: 'application/pdf',
          name: `${testPrefix}-private.pdf`,
          size: pdfBytes.byteLength,
        },
        overrideAccess: true,
      });

      await testPayload.create({
        collection: 'news',
        data: {
          _status: 'published',
          image: newsImage.id,
          slug: `${testPrefix}-published-news`,
          title: 'Synthetic published news',
        },
        overrideAccess: true,
      });
      await testPayload.create({
        collection: 'albums',
        data: {
          _status: 'published',
          photos: [albumImage.id],
          title: 'Synthetic published album',
        },
        overrideAccess: true,
      });
      await testPayload.create({
        collection: 'news',
        data: {
          _status: 'draft',
          image: draftImage.id,
          slug: `${testPrefix}-draft-news`,
          title: 'Synthetic draft news',
        },
        overrideAccess: true,
      });
      await testPayload.create({
        collection: 'news',
        data: {
          _status: 'published',
          image: privatePdf.id,
          slug: `${testPrefix}-non-image-news`,
          title: 'Synthetic news with non-image media reference',
        },
        overrideAccess: true,
      });

      const newsVariant = imageSizeFilename(newsImage, 'w480');
      const albumVariant = imageSizeFilename(albumImage, 'w960');
      const largestVariant = imageSizeFilename(newsImage, 'w1600');
      const draftVariant = imageSizeFilename(draftImage, 'w480');
      const privateVariant = imageSizeFilename(privateImage, 'w480');
      const newsResponse = await requestPayloadRoute([
        'media',
        'file',
        newsVariant,
      ]);
      const albumResponse = await requestPayloadRoute([
        'media',
        'file',
        albumVariant,
      ]);
      const largestResponse = await requestPayloadRoute([
        'media',
        'file',
        largestVariant,
      ]);
      expect(newsResponse.status).toBe(successfulResponseStatus);
      expect(newsResponse.headers.get('content-type')).toBe('image/webp');
      expect(newsResponse.headers.get('cache-control')).toBe(
        'private, no-store, max-age=0',
      );
      expect(newsResponse.headers.get('cdn-cache-control')).toBe('no-store');
      expect(newsResponse.headers.get('surrogate-control')).toBe('no-store');
      expect((await newsResponse.arrayBuffer()).byteLength).toBeGreaterThan(0);
      expect(albumResponse.status).toBe(successfulResponseStatus);
      expect(albumResponse.headers.get('content-type')).toBe('image/webp');
      expect((await albumResponse.arrayBuffer()).byteLength).toBeGreaterThan(0);
      expect(largestResponse.status).toBe(successfulResponseStatus);
      expect(largestResponse.headers.get('content-type')).toBe('image/webp');
      expect((await largestResponse.arrayBuffer()).byteLength).toBeGreaterThan(
        0,
      );
      const draftResponse = await requestPayloadRoute([
        'media',
        'file',
        draftVariant,
      ]);
      const privateResponse = await requestPayloadRoute([
        'media',
        'file',
        privateVariant,
      ]);
      expect(draftResponse.status).toBe(deniedResponseStatus);
      expect(privateResponse.status).toBe(deniedResponseStatus);
      const pdfResponse = await requestPayloadRoute([
        'media',
        'file',
        requiredFilename(propertyValue(privatePdf, 'filename')),
      ]);
      expect(pdfResponse.status).toBe(deniedResponseStatus);
      await expect(
        requestPayloadRoute([
          'media',
          'file',
          requiredFilename(propertyValue(newsImage, 'filename')),
        ]),
      ).resolves.toMatchObject({ status: deniedResponseStatus });
      const encodedTraversalResponse = await requestPayloadRoute([
        'media',
        'file',
        '..%2Fprivate.png',
      ]);
      expect(encodedTraversalResponse.status).not.toBe(
        successfulResponseStatus,
      );
      if (httpServerPort === undefined) {
        throw new Error('Temporary HTTP server port was not initialized');
      }
      // Preserve the single-encoded path across TCP, then decode route segments.
      networkRouteSlugs = [];
      networkMediaReadChecks = [];
      const networkAllowedResponse = await fetch(
        `http://127.0.0.1:${httpServerPort}/api/media/file/${encodeURIComponent(newsVariant)}`,
      );
      expect(networkAllowedResponse.status).toBe(successfulResponseStatus);
      expect(networkAllowedResponse.headers.get('content-type')).toBe(
        'image/webp',
      );
      expect(
        (await networkAllowedResponse.arrayBuffer()).byteLength,
      ).toBeGreaterThan(0);
      expect(networkRouteSlugs).toContainEqual(['media', 'file', newsVariant]);
      expect(networkMediaReadChecks).toContainEqual({
        filename: newsVariant,
        isReadingStaticFile: true,
      });

      networkRouteSlugs = [];
      networkMediaReadChecks = [];
      const networkTraversalResponse = await fetch(
        `http://127.0.0.1:${httpServerPort}/api/media/file/..%2F${testPrefix}-private.png`,
      );
      expect(networkTraversalResponse.status).toBe(deniedResponseStatus);
      expect(networkTraversalResponse.headers.get('content-type')).not.toBe(
        'image/webp',
      );
      expect(networkRouteSlugs).toContainEqual([
        'media',
        'file',
        `../${testPrefix}-private.png`,
      ]);
      expect(networkMediaReadChecks).toEqual([]);
      const listingResponse = await requestPayloadRoute(['media']);
      expect(listingResponse.status).toBe(deniedResponseStatus);
      const metadataResponse = await requestPayloadRoute([
        'media',
        String(newsImage.id),
      ]);
      expect(metadataResponse.status).toBe(deniedResponseStatus);

      const rangeResponse = await requestPayloadRoute(
        ['media', 'file', newsVariant],
        new Headers({ range: 'bytes=0-7' }),
      );
      expect(rangeResponse.status).toBe(partialResponseStatus);
      expect(rangeResponse.headers.get('cache-control')).toBe(
        'private, no-store, max-age=0',
      );
      const conditionalResponse = await requestPayloadRoute(
        ['media', 'file', newsVariant],
        new Headers({ ['if-none-match']: 'synthetic-etag' }),
      );
      // Payload's local handler does not emit ETags or 304s; the ordinary response
      // remains explicitly non-cacheable.
      expect(conditionalResponse.status).toBe(successfulResponseStatus);
      expect(conditionalResponse.headers.get('cache-control')).toBe(
        'private, no-store, max-age=0',
      );
    },
    integrationTestTimeout,
  );

  it(
    'rechecks shared published references and ignores draft edits to published news',
    async () => {
      const testPayload = getTestPayload();
      const sharedImage = await uploadImage(`${testPrefix}-shared.png`);
      const draftEditImage = await uploadImage(`${testPrefix}-draft-edit.png`);
      const news = await testPayload.create({
        collection: 'news',
        data: {
          _status: 'published',
          image: sharedImage.id,
          slug: `${testPrefix}-transition-news`,
          title: 'Synthetic transition news',
        },
        overrideAccess: true,
      });
      const album = await testPayload.create({
        collection: 'albums',
        data: {
          _status: 'published',
          photos: [sharedImage.id],
          title: 'Synthetic transition album',
        },
        overrideAccess: true,
      });
      const sharedVariant = imageSizeFilename(sharedImage, 'w480');
      const draftEditVariant = imageSizeFilename(draftEditImage, 'w480');

      expect(
        (await requestPayloadRoute(['media', 'file', sharedVariant])).status,
      ).toBe(successfulResponseStatus);
      await testPayload.update({
        collection: 'news',
        data: { _status: 'draft', image: draftEditImage.id },
        draft: true,
        id: news.id,
        overrideAccess: true,
      });
      expect(
        (await requestPayloadRoute(['media', 'file', sharedVariant])).status,
      ).toBe(successfulResponseStatus);
      expect(
        (await requestPayloadRoute(['media', 'file', draftEditVariant])).status,
      ).toBe(deniedResponseStatus);

      await testPayload.update({
        collection: 'news',
        data: { _status: 'draft' },
        draft: false,
        id: news.id,
        overrideAccess: true,
      });
      expect(
        (await requestPayloadRoute(['media', 'file', sharedVariant])).status,
      ).toBe(successfulResponseStatus);
      await testPayload.update({
        collection: 'albums',
        data: { _status: 'draft' },
        draft: false,
        id: album.id,
        overrideAccess: true,
      });
      expect(
        (await requestPayloadRoute(['media', 'file', sharedVariant])).status,
      ).toBe(deniedResponseStatus);
    },
    integrationTestTimeout,
  );

  it(
    'rechecks image relationships replaced on still-published News and Albums',
    async () => {
      const testPayload = getTestPayload();
      const sharedImage = await uploadImage(
        `${testPrefix}-relationship-shared.png`,
      );
      const newsReplacement = await uploadImage(
        `${testPrefix}-relationship-news-replacement.png`,
      );
      const albumReplacement = await uploadImage(
        `${testPrefix}-relationship-album-replacement.png`,
      );
      const news = await testPayload.create({
        collection: 'news',
        data: {
          _status: 'published',
          image: sharedImage.id,
          slug: `${testPrefix}-relationship-news`,
          title: 'Synthetic relationship news',
        },
        overrideAccess: true,
      });
      const album = await testPayload.create({
        collection: 'albums',
        data: {
          _status: 'published',
          photos: [sharedImage.id],
          title: 'Synthetic relationship album',
        },
        overrideAccess: true,
      });
      const sharedVariant = imageSizeFilename(sharedImage, 'w480');
      const newsReplacementVariant = imageSizeFilename(newsReplacement, 'w480');
      const albumReplacementVariant = imageSizeFilename(
        albumReplacement,
        'w480',
      );
      const responseFor = async (filename: string) =>
        requestPayloadRoute(['media', 'file', filename]);

      expect((await responseFor(sharedVariant)).status).toBe(
        successfulResponseStatus,
      );
      await testPayload.update({
        collection: 'news',
        data: { _status: 'published', image: newsReplacement.id },
        draft: false,
        id: news.id,
        overrideAccess: true,
      });
      expect((await responseFor(sharedVariant)).status).toBe(
        successfulResponseStatus,
      );
      expect((await responseFor(newsReplacementVariant)).status).toBe(
        successfulResponseStatus,
      );

      await testPayload.update({
        collection: 'albums',
        data: { _status: 'published', photos: [albumReplacement.id] },
        draft: false,
        id: album.id,
        overrideAccess: true,
      });
      expect((await responseFor(sharedVariant)).status).toBe(
        deniedResponseStatus,
      );
      expect((await responseFor(newsReplacementVariant)).status).toBe(
        successfulResponseStatus,
      );
      expect((await responseFor(albumReplacementVariant)).status).toBe(
        successfulResponseStatus,
      );

      const [publishedNews, publishedAlbum] = await Promise.all([
        testPayload.findByID({
          collection: 'news',
          depth: 0,
          draft: false,
          id: news.id,
          overrideAccess: true,
        }),
        testPayload.findByID({
          collection: 'albums',
          depth: 0,
          draft: false,
          id: album.id,
          overrideAccess: true,
        }),
      ]);
      expect(propertyValue(publishedNews, '_status')).toBe('published');
      expect(propertyValue(publishedAlbum, '_status')).toBe('published');
    },
    integrationTestTimeout,
  );
});
