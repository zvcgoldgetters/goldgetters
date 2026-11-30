import { describe, expect, it, vi } from 'vitest';
import { up } from '../../migrations/20261130_140000_simplify_rsvp_access';

describe('RSVP reconciliation guard', () => {
  it.each([0, 1, 2])(
    'does not change schema if guard %i finds unresolved data',
    async (failedGuard) => {
      const run = vi.fn();
      Array.from({ length: failedGuard + 1 }, (_, index) => index).forEach(
        (index) => {
          run.mockResolvedValueOnce({
            rows: [{ count: index === failedGuard ? 1 : 0 }],
          });
        },
      );
      await expect(up({ db: { run } } as never)).rejects.toThrow(
        'reconciliation',
      );
      expect(run).toHaveBeenCalledTimes(failedGuard + 1);
    },
  );
  it('applies schema changes only after all reconciliation guards pass', async () => {
    const run = vi.fn().mockResolvedValue({ rows: [{ count: 0 }] });
    await up({ db: { run } } as never);
    expect(run).toHaveBeenCalledTimes(6);
  });
});
