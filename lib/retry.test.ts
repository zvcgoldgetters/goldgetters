import { describe, expect, it, vi } from 'vitest';
import { isTransientNetworkError, withTransientRetry } from './retry';

describe('isTransientNetworkError', () => {
  it('detects nested transient socket errors up to the cause depth limit', () => {
    const socketError = Object.assign(new Error('other side closed'), {
      code: 'UND_ERR_SOCKET',
    });
    const fetchError = new Error('fetch failed', { cause: socketError });

    expect(isTransientNetworkError(fetchError)).toBe(true);
    expect(isTransientNetworkError(new Error('validation failed'))).toBe(false);
    expect(isTransientNetworkError('not an error')).toBe(false);
  });
});

describe('withTransientRetry', () => {
  it('retries transient network errors and does not retry permanent errors', async () => {
    const socketError = Object.assign(new Error('other side closed'), {
      code: 'UND_ERR_SOCKET',
    });
    const op = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(socketError)
      .mockResolvedValueOnce('ok');

    await expect(withTransientRetry(op)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);

    const permanentOp = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('permission denied'));

    await expect(withTransientRetry(permanentOp)).rejects.toThrow(
      'permission denied',
    );
    expect(permanentOp).toHaveBeenCalledTimes(1);
  });
});
