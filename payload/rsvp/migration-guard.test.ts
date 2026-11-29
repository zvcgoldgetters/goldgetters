import { describe, expect, it, vi } from 'vitest';
import { up } from '../../migrations/20261129_153216_rsvp_and_team_events';
import { up as auditSchedules } from '../../migrations/20261129_170000_audit_match_event_schedules';
import { up as dropColumns } from '../../migrations/20261129_154359_rsvp_events_drop_title_deadline';

describe('RSVP migration preflight', () => {
  it('stops before any writes when a legacy response needs reconciliation', async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ name: 'rsvp_responses' }] })
      .mockResolvedValueOnce({ rows: [{ count: 1 }] });

    await expect(up({ db: { run } } as never)).rejects.toThrow(
      'rsvp_responses contains records requiring reconciliation',
    );
    expect(run).toHaveBeenCalledTimes(5);
  });

  it('preserves existing deadline values before dropping fields', async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({ rows: [{ name: 'response_deadline' }] })
      .mockResolvedValueOnce({ rows: [{ count: 1 }] });
    await expect(dropColumns({ db: { run } } as never)).rejects.toThrow(
      'response_deadline values require reconciliation',
    );
    expect(run).toHaveBeenCalledTimes(2);
  });
  it('blocks conflicting existing match schedules without writing', async () => {
    const run = vi.fn().mockResolvedValue({ rows: [{ count: 1 }] });
    await expect(auditSchedules({ db: { run } } as never)).rejects.toThrow(
      'linked event schedules require reconciliation',
    );
    expect(run).toHaveBeenCalledOnce();
  });
});
