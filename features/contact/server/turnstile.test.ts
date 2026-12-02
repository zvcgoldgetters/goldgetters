import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyTurnstileToken } from './turnstile';

const { getSecretMock } = vi.hoisted(() => ({
  getSecretMock: vi.fn(() => 'secret-key'),
}));

vi.mock('@/lib/env/server', () => ({
  serverEnv: {
    get turnstileSecretKey() {
      return getSecretMock();
    },
  },
}));

describe('verifyTurnstileToken', () => {
  afterEach(() => {
    getSecretMock.mockReturnValue('secret-key');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns false when the Turnstile secret key is missing', async () => {
    getSecretMock.mockReturnValue('');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(verifyTurnstileToken('token')).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns true when Cloudflare siteverify responds with success', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ success: true }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(verifyTurnstileToken('valid-token')).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          secret: 'secret-key',
          response: 'valid-token',
        }),
      }),
    );
  });

  it('returns false when Cloudflare siteverify returns a non-ok status or failure payload', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({ ok: false })
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({ success: false }),
        }),
    );

    await expect(verifyTurnstileToken('bad-status')).resolves.toBe(false);
    await expect(verifyTurnstileToken('rejected')).resolves.toBe(false);
  });

  it('returns false when the verification request throws', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('network error')),
    );

    await expect(verifyTurnstileToken('token')).resolves.toBe(false);
  });
});
