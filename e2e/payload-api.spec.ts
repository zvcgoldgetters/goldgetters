import { test, expect } from './fixtures';

const OK_STATUS = 200;
const FORBIDDEN_STATUS = 403;
const NOT_FOUND_STATUS = 404;

const collections = [
  'users',
  'players',
  'teams',
  'venues',
  'leagues',
  'seasons',
  'matches',
  'team-events',
  'reports',
  'previews',
  'news',
  'albums',
  'media',
  'bookings',
  'source-records',
] as const;

test.describe('Payload domain API', () => {
  test('disables forgot-password and serves OTP request without exposing account existence', async ({
    request,
  }) => {
    const forgotResponse = await request.post('/api/users/forgot-password', {
      data: { email: 'missing-user@example.test' },
    });
    expect(forgotResponse.status()).toBe(FORBIDDEN_STATUS);

    const otpResponse = await request.post('/api/auth/otp/request', {
      data: { email: 'missing-user@example.test' },
    });

    expect(otpResponse.status()).toBe(OK_STATUS);
    await expect(otpResponse).toBeOK();
    expect(otpResponse.headers()['referrer-policy']).toBe('no-referrer');
    expect(await otpResponse.json()).toMatchObject({
      ok: true,
      message: expect.any(String),
    });
  });

  test('denies unauthenticated REST reads across all collections and globals', async ({
    request,
  }) => {
    const protectedEndpoints = [
      ...collections.map((collection) => `/api/${collection}?limit=1`),
      '/api/globals/club-settings',
    ];

    await Promise.all(
      protectedEndpoints.map(async (endpoint) => {
        const response = await request.get(endpoint);

        expect(response.status(), endpoint).toBe(FORBIDDEN_STATUS);
      }),
    );

    const lockedDocumentsResponse = await request.get(
      '/api/payload-locked-documents?limit=1',
    );
    expect(lockedDocumentsResponse.status()).toBe(NOT_FOUND_STATUS);
  });
});
