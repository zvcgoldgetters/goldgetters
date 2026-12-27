import { describe, expect, it } from 'vitest';
import {
  authResponseHeaders,
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_OK,
  HTTP_TOO_MANY_REQUESTS,
  HTTP_UNAUTHORIZED,
  parseJsonBody,
  readClientIp,
} from './http';

describe('auth HTTP helpers', () => {
  it('sets no-store, no-referrer, and optional Set-Cookie headers', () => {
    const plain = authResponseHeaders();
    expect(plain.get('Cache-Control')).toBe('no-store');
    expect(plain.get('Referrer-Policy')).toBe('no-referrer');
    expect(plain.get('Set-Cookie')).toBeNull();

    const withCookie = authResponseHeaders('payload-token=abc; HttpOnly');
    expect(withCookie.get('Set-Cookie')).toBe('payload-token=abc; HttpOnly');
    expect(HTTP_OK).toBe(200);
    expect(HTTP_BAD_REQUEST).toBe(400);
    expect(HTTP_UNAUTHORIZED).toBe(401);
    expect(HTTP_FORBIDDEN).toBe(403);
    expect(HTTP_TOO_MANY_REQUESTS).toBe(429);
  });

  it('only accepts valid Vercel edge client addresses', () => {
    const request = new Request('https://example.test', {
      headers: new Headers([
        ['x-forwarded-for', '203.0.113.1'],
        ['x-vercel-forwarded-for', '198.51.100.2'],
      ]),
    });
    expect(readClientIp(request, {})).toBeUndefined();
    expect(readClientIp(request, Object.fromEntries([['VERCEL', '1']]))).toBe(
      '198.51.100.2',
    );
    const forged = new Request('https://example.test', {
      headers: new Headers([
        ['x-vercel-forwarded-for', '198.51.100.2, 1.2.3.4'],
      ]),
    });
    expect(
      readClientIp(forged, Object.fromEntries([['VERCEL', '1']])),
    ).toBeUndefined();
  });

  it('parses JSON object bodies and rejects invalid or non-object payloads', async () => {
    const valid = await parseJsonBody(
      new Request('https://example.test', {
        method: 'POST',
        body: JSON.stringify({ email: 'user@example.test' }),
      }),
    );
    expect(valid).toEqual({ email: 'user@example.test' });

    const arrayBody = await parseJsonBody(
      new Request('https://example.test', {
        method: 'POST',
        body: JSON.stringify(['not', 'an', 'object']),
      }),
    );
    expect(arrayBody).toBeNull();

    const invalidJson = await parseJsonBody(
      new Request('https://example.test', {
        method: 'POST',
        body: '{bad json',
      }),
    );
    expect(invalidJson).toBeNull();
  });
});
