import type { CollectionConfig, Config } from 'payload';
import { s3Storage } from '@payloadcms/storage-s3';
import {
  applyPrivateMediaResponseHeaders,
  applyRevalidatedMediaVariantResponseHeaders,
  isPublicMediaVariant,
} from './media/privateMediaResponseHeaders';

type MediaStaticHandler = NonNullable<
  Exclude<NonNullable<CollectionConfig['upload']>, boolean>['handlers']
>[number];

const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const HTTP_RESET_CONTENT = 205;
const HTTP_PARTIAL_CONTENT = 206;
const HTTP_NOT_MODIFIED = 304;
const CACHEABLE_MEDIA_STATUSES = new Set([
  HTTP_OK,
  HTTP_PARTIAL_CONTENT,
  HTTP_NOT_MODIFIED,
]);
const NULL_BODY_STATUSES = new Set([
  HTTP_NO_CONTENT,
  HTTP_RESET_CONTENT,
  HTTP_NOT_MODIFIED,
]);

function isAnonymousRequest(req: Parameters<MediaStaticHandler>[0]): boolean {
  if (req.user) {
    return false;
  }
  return !req.headers.get('authorization');
}

/**
 * Enable conditional revalidation (`private, no-cache`, preserving `ETag` so
 * matching `If-None-Match` requests return `304 Not Modified`) only for
 * anonymous, successful responses serving an explicitly generated image variant
 * (`w480`, `w960`, `w1600`). Shared CDNs receive `private, no-store` /
 * `Surrogate-Control: no-store` so every request still passes origin auth and
 * `readPublishedMedia` for instant revocation. Originals, non-image uploads,
 * errors, and authenticated/editorial requests receive fail-closed
 * `private, no-store, max-age=0` headers even when an adapter returns early
 * before `Media.upload.modifyResponseHeaders`.
 */
export function wrapMediaStaticHandler(
  handler: MediaStaticHandler,
): MediaStaticHandler {
  return (async (req, args) => {
    const response = await handler(req, args);
    if (!(response instanceof Response)) {
      return response;
    }
    const isRevalidatedVariant =
      CACHEABLE_MEDIA_STATUSES.has(response.status) &&
      isAnonymousRequest(req) &&
      isPublicMediaVariant({
        doc: args.doc,
        filename: args.params.filename,
      });
    const headers = isRevalidatedVariant
      ? applyRevalidatedMediaVariantResponseHeaders({
          headers: new Headers(response.headers),
        })
      : applyPrivateMediaResponseHeaders({
          headers: new Headers(response.headers),
        });
    return new Response(
      NULL_BODY_STATUSES.has(response.status) ? null : response.body,
      {
        headers,
        status: response.status,
        statusText: response.statusText,
      },
    );
  }) as MediaStaticHandler;
}

function withRevalidatedVariantCaching(
  plugin: (incomingConfig: Config) => Config | Promise<Config>,
) {
  return async (incomingConfig: Config): Promise<Config> => {
    const config = await plugin(incomingConfig);
    return {
      ...config,
      collections: (config.collections ?? []).map((collection) => {
        if (
          collection.slug !== 'media' ||
          !collection.upload ||
          typeof collection.upload !== 'object' ||
          !Array.isArray(collection.upload.handlers)
        ) {
          return collection;
        }
        return {
          ...collection,
          upload: {
            ...collection.upload,
            handlers: collection.upload.handlers.map((handler) =>
              wrapMediaStaticHandler(handler),
            ),
          },
        };
      }),
    };
  };
}

function validateEndpoint(endpoint: string): void {
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined;
  if (!url || url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('S3_ENDPOINT must be an HTTPS URL without credentials');
  }
}

/** Keep storage disabled until all settings are explicitly supplied, while keeping the schema consistent. */
export function createMediaStorage(
  env: Record<string, string | undefined> = process.env,
) {
  const enabled = env.S3_ENABLED?.trim().toLowerCase();
  if (!enabled || enabled === 'false') {
    return s3Storage({
      enabled: false,
      alwaysInsertFields: true,
      bucket: '',
      collections: { media: {} },
      config: {},
      signedDownloads: false,
    });
  }
  if (enabled !== 'true') {
    throw new Error('S3_ENABLED must be true or false');
  }

  const bucket = env.S3_BUCKET?.trim();
  const region = env.S3_REGION?.trim();
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim();
  if (!bucket || !region || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'S3 storage requires a bucket, region, access key, and secret key',
    );
  }
  const endpoint = env.S3_ENDPOINT?.trim();
  if (endpoint) {
    validateEndpoint(endpoint);
  }
  return withRevalidatedVariantCaching(
    s3Storage({
      enabled: true,
      alwaysInsertFields: true,
      bucket,
      collections: { media: {} },
      signedDownloads: false,
      config: {
        region,
        credentials: { accessKeyId, secretAccessKey },
        ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
      },
    }),
  );
}
