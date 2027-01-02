import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_INTERNAL_ERROR = 500;
const SECOND_CALL = 2;

const { getSecretMock, sendContactEmailMock, verifyTurnstileTokenMock } =
  vi.hoisted(() => ({
    getSecretMock: vi.fn(() => ''),
    sendContactEmailMock: vi.fn(),
    verifyTurnstileTokenMock: vi.fn(),
  }));

vi.mock('@/lib/env/request', () => ({
  getRequestServerEnv: () =>
    Promise.resolve({ turnstileSecretKey: getSecretMock() }),
}));

vi.mock('@/features/contact/server/mailer', () => ({
  sendContactEmail: sendContactEmailMock,
}));

vi.mock('@/features/contact/server/turnstile', () => ({
  verifyTurnstileToken: verifyTurnstileTokenMock,
}));

vi.mock('@/lib/env/server', () => ({
  serverEnv: {
    get turnstileSecretKey() {
      return getSecretMock();
    },
  },
}));

function makeRequest(body: unknown): Request {
  return new Request('https://goldgetters.be/api/contact', {
    body: JSON.stringify(body),
    headers: new Headers([['Content-Type', 'application/json']]),
    method: 'POST',
  });
}

const validPayload = {
  email: 'speler@example.test',
  message: 'Graag meer info.',
  name: 'Test Speler',
  subject: 'Lidmaatschap',
};

describe('POST /api/contact', () => {
  afterEach(() => {
    getSecretMock.mockReturnValue('');
    vi.clearAllMocks();
  });

  it('returns 400 when validation fails', async () => {
    const response = await POST(makeRequest({ ...validPayload, email: 'bad' }));
    expect(response.status).toBe(HTTP_BAD_REQUEST);
    await expect(response.json()).resolves.toEqual({
      error: 'Ongeldig e-mailadres',
    });
  });

  it('rejects non-allowlisted category values before Turnstile or SMTP', async () => {
    getSecretMock.mockReturnValue('secret');
    const response = await POST(
      makeRequest({ ...validPayload, category: 'sponsoring' }),
    );
    expect(response.status).toBe(HTTP_BAD_REQUEST);
    await expect(response.json()).resolves.toEqual({
      error: 'Ongeldige categorie',
    });
    expect(verifyTurnstileTokenMock).not.toHaveBeenCalled();
    expect(sendContactEmailMock).not.toHaveBeenCalled();
  });

  it('defaults omitted category to algemeen and forwards allowlisted categories', async () => {
    sendContactEmailMock.mockResolvedValue(true);

    const omitted = await POST(makeRequest(validPayload));
    expect(omitted.status).toBe(HTTP_OK);
    expect(sendContactEmailMock).toHaveBeenNthCalledWith(
      1,
      {
        ...validPayload,
        category: 'algemeen',
        turnstileToken: undefined,
      },
      expect.any(Object),
    );

    const matchRequest = await POST(
      makeRequest({ ...validPayload, category: 'wedstrijdaanvraag' }),
    );
    expect(matchRequest.status).toBe(HTTP_OK);
    expect(sendContactEmailMock).toHaveBeenNthCalledWith(
      SECOND_CALL,
      {
        ...validPayload,
        category: 'wedstrijdaanvraag',
        turnstileToken: undefined,
      },
      expect.any(Object),
    );
  });

  it('requires and verifies Turnstile when turnstileSecretKey is configured', async () => {
    getSecretMock.mockReturnValue('secret');

    const missingToken = await POST(makeRequest(validPayload));
    expect(missingToken.status).toBe(HTTP_BAD_REQUEST);
    expect(verifyTurnstileTokenMock).not.toHaveBeenCalled();

    verifyTurnstileTokenMock.mockResolvedValueOnce(false);
    const invalidToken = await POST(
      makeRequest({ ...validPayload, turnstileToken: 'bad-token' }),
    );
    expect(invalidToken.status).toBe(HTTP_BAD_REQUEST);
    expect(verifyTurnstileTokenMock).toHaveBeenCalledWith(
      'bad-token',
      'secret',
    );
  });

  it('returns 500 when email sending fails and 200 when it succeeds', async () => {
    sendContactEmailMock.mockResolvedValueOnce(false);
    const failed = await POST(makeRequest(validPayload));
    expect(failed.status).toBe(HTTP_INTERNAL_ERROR);

    getSecretMock.mockReturnValue('secret');
    verifyTurnstileTokenMock.mockResolvedValueOnce(true);
    sendContactEmailMock.mockResolvedValueOnce(true);
    const succeeded = await POST(
      makeRequest({ ...validPayload, turnstileToken: 'good-token' }),
    );
    expect(succeeded.status).toBe(HTTP_OK);
    await expect(succeeded.json()).resolves.toEqual({
      message: 'E-mail succesvol verzonden',
    });
  });

  it('returns 500 on malformed JSON requests', async () => {
    const response = await POST(
      new Request('https://goldgetters.be/api/contact', {
        body: '{invalid-json',
        method: 'POST',
      }),
    );
    expect(response.status).toBe(HTTP_INTERNAL_ERROR);
  });
});
