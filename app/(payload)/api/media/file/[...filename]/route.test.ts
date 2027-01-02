import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getFileHandler } from '../../../../../../node_modules/payload/dist/uploads/endpoints/getFile.js';
import { routeError } from '../../../../../../node_modules/payload/dist/utilities/routeError.js';
import { readPublishedMedia } from '@/payload/access/publishedMedia';
import {
  applyPrivateMediaResponseHeaders,
  REVALIDATED_MEDIA_CACHE_CONTROL,
  REVALIDATED_MEDIA_CDN_CACHE_CONTROL,
  REVALIDATED_MEDIA_SURROGATE_CONTROL,
} from '@/payload/media/privateMediaResponseHeaders';
import { wrapMediaStaticHandler } from '@/payload/s3Storage';
import { GET, OPTIONS } from './route';

type MockSlugContext = {
  params: Promise<{ slug?: string[] }>;
};

const { mockRestGet, mockRestOptions } = vi.hoisted(() => ({
  mockRestGet:
    vi.fn<(request: Request, args: MockSlugContext) => Promise<Response>>(),
  mockRestOptions:
    vi.fn<(request: Request, args: MockSlugContext) => Promise<Response>>(),
}));

vi.mock('@payload-config', () => ({ default: {} }));
vi.mock('@payloadcms/next/routes', () => ({
  ['REST_GET']: () => mockRestGet,
  ['REST_OPTIONS']: () => mockRestOptions,
}));

const HTTP_OK = 200;
const HTTP_NOT_MODIFIED = 304;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

type MediaRecord = {
  id: number;
  filename: string;
  mimeType: string;
  sizes?: Record<string, { filename: string }>;
};

function buildMockPayloadReq({
  filename,
  mediaDocs,
  publishedNewsMediaIds,
  user = null,
  headers = new Headers(),
  staticHandler,
}: {
  filename: string;
  mediaDocs: MediaRecord[];
  publishedNewsMediaIds: readonly number[];
  user?: { id: number; roles: string[] } | null;
  headers?: Headers;
  staticHandler: ReturnType<typeof wrapMediaStaticHandler>;
}) {
  const translate = (key: string) => key;
  const find = vi.fn(
    ({ collection, where }: { collection: string; where?: unknown }) => {
      if (collection === 'media') {
        const or =
          (where as { or?: Record<string, { equals: string }>[] }).or ?? [];
        const matched = mediaDocs.filter((doc) =>
          or.some((clause) => {
            const entries = Object.entries(clause);
            if (entries.length === 0) {
              return false;
            }
            const [key, cond] = entries[0];
            const sizeKey = key.split('.')[1];
            return doc.sizes?.[sizeKey]?.filename === cond.equals;
          }),
        );
        return Promise.resolve({ docs: matched });
      }
      if (collection === 'news') {
        const and =
          (where as { and?: { image?: { equals: number } }[] }).and ?? [];
        const imageId = and.find((clause) => clause.image)?.image?.equals;
        const matched =
          imageId !== undefined && publishedNewsMediaIds.includes(imageId)
            ? [{ title: 'Published news' }]
            : [];
        return Promise.resolve({ docs: matched });
      }
      return Promise.resolve({ docs: [] });
    },
  );

  const findOne = vi.fn(({ where }: { where?: { and?: unknown[] } }) => {
    const clauses = where?.and ?? [];
    const filenameClause = clauses.find(
      (clause) =>
        typeof clause === 'object' && clause !== null && 'or' in clause,
    ) as { or?: Record<string, { equals: string }>[] } | undefined;
    const idClause = clauses.find(
      (clause) =>
        typeof clause === 'object' && clause !== null && 'id' in clause,
    ) as { id?: { equals: number } } | undefined;
    const matched = mediaDocs.find((doc) => {
      if (idClause?.id && doc.id !== idClause.id.equals) {
        return false;
      }
      return (filenameClause?.or ?? []).some((option) => {
        const [key, cond] = Object.entries(option)[0] ?? [];
        if (key === 'filename') {
          return doc.filename === cond.equals;
        }
        const sizeKey = key.split('.')[1];
        return doc.sizes?.[sizeKey]?.filename === cond.equals;
      });
    });
    return Promise.resolve(matched ?? null);
  });

  const collectionConfig = {
    slug: 'media',
    access: { read: readPublishedMedia },
    fields: [],
    hooks: { afterError: [] },
    upload: {
      handlers: [staticHandler],
      imageSizes: [{ name: 'w480' }, { name: 'w960' }, { name: 'w1600' }],
      modifyResponseHeaders: applyPrivateMediaResponseHeaders,
    },
  };

  const payload = {
    collections: {
      media: { config: collectionConfig },
      news: { config: { fields: [] } },
      albums: { config: { fields: [] } },
      players: { config: { fields: [{ name: 'photo' }] } },
      teams: { config: { fields: [{ name: 'image' }] } },
      leagues: { config: { fields: [{ name: 'logo' }] } },
      venues: { config: { fields: [{ name: 'image' }] } },
      matches: { config: { fields: [] } },
    },
    config: {
      cors: [],
      debug: false,
      hooks: {},
      loggingLevels: {},
    },
    db: { findOne, queryDrafts: vi.fn(() => Promise.resolve({ docs: [] })) },
    find,
    logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
  };

  return {
    headers,
    i18n: { ['t']: translate },
    payload,
    routeParams: { collection: 'media', filename },
    searchParams: new URLSearchParams(),
    ['t']: translate,
    user,
  };
}

async function runRealGetFileThroughRoute(req: Record<string, unknown>) {
  try {
    return await getFileHandler(req as never);
  } catch (error) {
    return routeError({
      collection: { config: { slug: 'media', hooks: {} } } as never,
      config: { cors: [], debug: false, hooks: {} } as never,
      err: error as never,
      req: req as never,
    });
  }
}

function expectFailClosedHeaders(response: Response) {
  expect(response.headers.get('cache-control')).toBe(
    'private, no-store, max-age=0',
  );
  expect(response.headers.get('cdn-cache-control')).toBe('no-store');
  expect(response.headers.get('surrogate-control')).toBe('no-store');
}

describe('/api/media/file/[...filename] route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forwards slug segments and applies fail-closed headers on pre-handler 403 for denied original, unpublished variant, missing filename, and path traversal', async () => {
    const mediaDocs: MediaRecord[] = [
      {
        id: 1,
        filename: 'photo-original.jpg',
        mimeType: 'image/jpeg',
        sizes: { w480: { filename: 'photo-w480.webp' } },
      },
      {
        id: 2,
        filename: 'draft-original.jpg',
        mimeType: 'image/jpeg',
        sizes: { w480: { filename: 'draft-w480.webp' } },
      },
    ];
    const staticHandler = wrapMediaStaticHandler(
      vi.fn(() => Promise.resolve(new Response('should-not-run'))),
    );
    const deniedCases = [
      'photo-original.jpg',
      'draft-w480.webp',
      'missing-w480.webp',
      '../secret.jpg',
    ];

    await Promise.all(
      deniedCases.map(async (filename) => {
        mockRestGet.mockImplementationOnce(async (_request, args) => {
          const { slug } = await args.params;
          expect(slug).toEqual(['media', 'file', ...filename.split('/')]);
          const req = buildMockPayloadReq({
            filename,
            mediaDocs,
            publishedNewsMediaIds: [1],
            staticHandler,
          });
          return runRealGetFileThroughRoute(req);
        });

        const response = await GET(
          new Request(`https://goldgetters.be/api/media/file/${filename}`),
          { params: Promise.resolve({ filename: filename.split('/') }) },
        );

        expect(response.status).toBe(HTTP_FORBIDDEN);
        expectFailClosedHeaders(response);
      }),
    );
  });

  it('preserves conditional revalidation headers on anonymous published variants and fails closed after revocation', async () => {
    const mediaDocs: MediaRecord[] = [
      {
        id: 1,
        filename: 'photo-original.jpg',
        mimeType: 'image/jpeg',
        sizes: { w480: { filename: 'photo-w480.webp' } },
      },
    ];
    const getPublishedIds = vi.fn<() => readonly number[]>(() => [1]);
    const staticHandler = wrapMediaStaticHandler((req) => {
      const baseHeaders = applyPrivateMediaResponseHeaders({
        headers: new Headers([
          ['content-type', 'image/webp'],
          ['etag', '"variant-etag"'],
        ]),
      });
      if (req.headers.get('if-none-match') === '"variant-etag"') {
        return Promise.resolve(
          new Response(null, {
            headers: baseHeaders,
            status: HTTP_NOT_MODIFIED,
          }),
        );
      }
      return Promise.resolve(
        new Response('webp-bytes', { headers: baseHeaders, status: HTTP_OK }),
      );
    });

    mockRestGet.mockImplementation(async (request) => {
      const req = buildMockPayloadReq({
        filename: 'photo-w480.webp',
        headers: new Headers(request.headers),
        mediaDocs,
        publishedNewsMediaIds: getPublishedIds(),
        staticHandler,
      });
      return runRealGetFileThroughRoute(req);
    });

    const initial = await GET(
      new Request('https://goldgetters.be/api/media/file/photo-w480.webp'),
      { params: Promise.resolve({ filename: ['photo-w480.webp'] }) },
    );
    expect(initial.status).toBe(HTTP_OK);
    expect(initial.headers.get('cache-control')).toBe(
      REVALIDATED_MEDIA_CACHE_CONTROL,
    );
    expect(initial.headers.get('cdn-cache-control')).toBe(
      REVALIDATED_MEDIA_CDN_CACHE_CONTROL,
    );
    expect(initial.headers.get('surrogate-control')).toBe(
      REVALIDATED_MEDIA_SURROGATE_CONTROL,
    );
    expect(initial.headers.get('etag')).toBe('"variant-etag"');

    const revalidated = await GET(
      new Request('https://goldgetters.be/api/media/file/photo-w480.webp', {
        headers: { ['if-none-match']: '"variant-etag"' },
      }),
      { params: Promise.resolve({ filename: ['photo-w480.webp'] }) },
    );
    expect(revalidated.status).toBe(HTTP_NOT_MODIFIED);
    expect(revalidated.headers.get('cache-control')).toBe(
      REVALIDATED_MEDIA_CACHE_CONTROL,
    );
    expect(revalidated.headers.get('cdn-cache-control')).toBe(
      REVALIDATED_MEDIA_CDN_CACHE_CONTROL,
    );
    expect(revalidated.headers.get('surrogate-control')).toBe(
      REVALIDATED_MEDIA_SURROGATE_CONTROL,
    );
    expect(revalidated.headers.get('etag')).toBe('"variant-etag"');

    // Revoke publication: subsequent request fails checkFileAccess before staticHandler.
    getPublishedIds.mockReturnValue([]);
    const revoked = await GET(
      new Request('https://goldgetters.be/api/media/file/photo-w480.webp', {
        headers: { ['if-none-match']: '"variant-etag"' },
      }),
      { params: Promise.resolve({ filename: ['photo-w480.webp'] }) },
    );
    expect(revoked.status).toBe(HTTP_FORBIDDEN);
    expectFailClosedHeaders(revoked);
  });

  it('applies fail-closed headers to 404, un-stamped 200, and OPTIONS responses', async () => {
    mockRestGet.mockResolvedValueOnce(
      new Response('not found', { status: HTTP_NOT_FOUND }),
    );
    const notFound = await GET(
      new Request('https://goldgetters.be/api/media/file/nope.webp'),
      { params: Promise.resolve({ filename: ['nope.webp'] }) },
    );
    expect(notFound.status).toBe(HTTP_NOT_FOUND);
    expectFailClosedHeaders(notFound);

    mockRestGet.mockResolvedValueOnce(
      new Response('unstamped', { status: HTTP_OK }),
    );
    const unstamped = await GET(
      new Request('https://goldgetters.be/api/media/file/unstamped.webp'),
      { params: Promise.resolve({ filename: ['unstamped.webp'] }) },
    );
    expect(unstamped.status).toBe(HTTP_OK);
    expectFailClosedHeaders(unstamped);

    mockRestOptions.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const optionsResponse = await OPTIONS(
      new Request('https://goldgetters.be/api/media/file/photo-w480.webp', {
        method: 'OPTIONS',
      }),
      { params: Promise.resolve({ filename: ['photo-w480.webp'] }) },
    );
    expectFailClosedHeaders(optionsResponse);
  });
});
