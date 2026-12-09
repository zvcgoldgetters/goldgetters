// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as bootstrapPost } from './bootstrap-first-user/route';
import { POST as requestOtpPost } from './otp/request/route';
import { POST as verifyOtpPost } from './otp/verify/route';

const mocks = vi.hoisted(() => ({
  getPayload: vi.fn(),
  requestOtpLogin: vi.fn(),
  verifyOtpLogin: vi.fn(),
}));

vi.mock('@/payload.config', () => ({
  default: Promise.resolve({}),
}));

vi.mock('payload', () => ({
  getPayload: mocks.getPayload,
}));

vi.mock('@/payload/auth/otp', () => ({
  requestOtpLogin: mocks.requestOtpLogin,
  verifyOtpLogin: mocks.verifyOtpLogin,
}));

const STATUS_OK = 200;
const STATUS_BAD_REQUEST = 400;
const STATUS_UNAUTHORIZED = 401;
const STATUS_FORBIDDEN = 403;
const STATUS_TOO_MANY = 429;
const TOKEN_EXP = 1_800_000_000;

describe('auth API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPayload.mockResolvedValue({});
  });

  it('handles /api/auth/otp/request validation, IP rate limits, and generic success', async () => {
    const missingEmail = await requestOtpPost(
      new Request('https://example.test/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    );
    expect(missingEmail.status).toBe(STATUS_BAD_REQUEST);
    expect(missingEmail.headers.get('Referrer-Policy')).toBe('no-referrer');

    mocks.requestOtpLogin.mockResolvedValueOnce({
      ok: false,
      rateLimitedIp: true,
    });
    const rateLimited = await requestOtpPost(
      new Request('https://example.test/api/auth/otp/request', {
        method: 'POST',
        headers: new Headers([['x-forwarded-for', '198.51.100.4']]),
        body: JSON.stringify({ email: 'user@example.test' }),
      }),
    );
    expect(rateLimited.status).toBe(STATUS_TOO_MANY);

    mocks.requestOtpLogin.mockResolvedValueOnce({ ok: true });
    const success = await requestOtpPost(
      new Request('https://example.test/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ email: 'user@example.test' }),
      }),
    );
    expect(success.status).toBe(STATUS_OK);
    expect(success.headers.get('Cache-Control')).toBe('no-store');
  });

  it('handles /api/auth/otp/verify validation, failures, and cookie issuance', async () => {
    const missingFields = await verifyOtpPost(
      new Request('https://example.test/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ email: 'user@example.test' }),
      }),
    );
    expect(missingFields.status).toBe(STATUS_BAD_REQUEST);

    mocks.verifyOtpLogin.mockResolvedValueOnce({ ok: false });
    const invalid = await verifyOtpPost(
      new Request('https://example.test/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ email: 'user@example.test', code: '123456' }),
      }),
    );
    expect(invalid.status).toBe(STATUS_UNAUTHORIZED);

    mocks.verifyOtpLogin.mockResolvedValueOnce({
      ok: true,
      exp: TOKEN_EXP,
      setCookie: 'payload-token=jwt; Path=/; HttpOnly',
      token: 'jwt',
      user: { id: 1, email: 'user@example.test', roles: ['editor'] },
    });
    const verified = await verifyOtpPost(
      new Request('https://example.test/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ email: 'user@example.test', code: '123456' }),
      }),
    );
    expect(verified.status).toBe(STATUS_OK);
    expect(verified.headers.get('Set-Cookie')).toBe(
      'payload-token=jwt; Path=/; HttpOnly',
    );
  });

  it('refuses public first-user bootstrap', () => {
    const response = bootstrapPost();
    expect(response.status).toBe(STATUS_FORBIDDEN);
    expect(mocks.getPayload).not.toHaveBeenCalled();
  });
});
