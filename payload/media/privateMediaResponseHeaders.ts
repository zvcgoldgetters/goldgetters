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
