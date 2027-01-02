const PUBLIC_IMAGE_SIZE_KEYS = ['w480', 'w960', 'w1600'] as const;

export const REVALIDATED_MEDIA_CACHE_CONTROL = 'private, no-cache';
export const REVALIDATED_MEDIA_CDN_CACHE_CONTROL = 'private, no-store';
export const REVALIDATED_MEDIA_SURROGATE_CONTROL = 'no-store';

const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const HTTP_RESET_CONTENT = 205;
const HTTP_PARTIAL_CONTENT = 206;
const HTTP_NOT_MODIFIED = 304;
const REVALIDATED_MEDIA_STATUSES = new Set([
  HTTP_OK,
  HTTP_PARTIAL_CONTENT,
  HTTP_NOT_MODIFIED,
]);
const NULL_BODY_STATUSES = new Set([
  HTTP_NO_CONTENT,
  HTTP_RESET_CONTENT,
  HTTP_NOT_MODIFIED,
]);

export function isPublicMediaVariant({
  doc,
  filename,
}: {
  doc: unknown;
  filename: unknown;
}): boolean {
  if (typeof filename !== 'string' || !filename) {
    return false;
  }
  if (typeof doc !== 'object' || doc === null) {
    return false;
  }
  const record = doc as {
    mimeType?: unknown;
    sizes?: Record<string, { filename?: unknown } | undefined>;
  };
  if (
    typeof record.mimeType !== 'string' ||
    !record.mimeType.toLowerCase().startsWith('image/')
  ) {
    return false;
  }
  if (!record.sizes || typeof record.sizes !== 'object') {
    return false;
  }
  return PUBLIC_IMAGE_SIZE_KEYS.some(
    (size) => record.sizes?.[size]?.filename === filename,
  );
}

export function applyPrivateMediaResponseHeaders({
  headers,
}: {
  headers: Headers;
}): Headers {
  headers.set('Cache-Control', 'private, no-store, max-age=0');
  headers.set('CDN-Cache-Control', 'no-store');
  headers.set('Surrogate-Control', 'no-store');
  return headers;
}

export function applyRevalidatedMediaVariantResponseHeaders({
  headers,
}: {
  headers: Headers;
}): Headers {
  headers.set('Cache-Control', REVALIDATED_MEDIA_CACHE_CONTROL);
  headers.set('CDN-Cache-Control', REVALIDATED_MEDIA_CDN_CACHE_CONTROL);
  headers.set('Surrogate-Control', REVALIDATED_MEDIA_SURROGATE_CONTROL);
  return headers;
}

/**
 * Enforce fail-closed private/no-store headers at the `/api/media/file/*` HTTP
 * boundary so pre-handler errors (such as Payload's `Forbidden` 403 before
 * `wrapMediaStaticHandler` runs) never leave without cache-prevention headers.
 * Responses already stamped with the exact approved conditional-revalidation
 * headers for anonymous published variants pass through untouched.
 */
export function ensureMediaFileResponseHeaders(response: Response): Response {
  const isApprovedRevalidatedResponse =
    REVALIDATED_MEDIA_STATUSES.has(response.status) &&
    response.headers.get('cache-control') === REVALIDATED_MEDIA_CACHE_CONTROL &&
    response.headers.get('cdn-cache-control') ===
      REVALIDATED_MEDIA_CDN_CACHE_CONTROL &&
    response.headers.get('surrogate-control') ===
      REVALIDATED_MEDIA_SURROGATE_CONTROL;

  if (isApprovedRevalidatedResponse) {
    return response;
  }

  const headers = applyPrivateMediaResponseHeaders({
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
}
