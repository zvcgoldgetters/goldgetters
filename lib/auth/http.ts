import { isIP } from 'node:net';

export const HTTP_OK = 200;
export const HTTP_BAD_REQUEST = 400;
export const HTTP_UNAUTHORIZED = 401;
export const HTTP_FORBIDDEN = 403;
export const HTTP_TOO_MANY_REQUESTS = 429;

export function authResponseHeaders(setCookie?: string): Headers {
  const headers = new Headers();
  headers.set('Cache-Control', 'no-store');
  headers.set('Referrer-Policy', 'no-referrer');
  if (setCookie) {
    headers.set('Set-Cookie', setCookie);
  }
  return headers;
}

export function readClientIp(
  request: Request,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  // Vercel replaces this header at its trusted edge. Never accept arbitrary
  // forwarded headers on other hosts; missing IPs share a fail-closed bucket.
  if (env.VERCEL !== '1') {
    return undefined;
  }
  const ip = request.headers.get('x-vercel-forwarded-for')?.trim();
  return ip && isIP(ip) ? ip : undefined;
}

export async function parseJsonBody(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}
