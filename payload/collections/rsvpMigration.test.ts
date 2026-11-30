import { describe, expect, it, vi } from 'vitest';
import { up } from '../../migrations/20261130_140000_simplify_rsvp_access';

type QueryChunk = { value?: unknown[] };
type Query = { [key: string]: unknown; queryChunks?: QueryChunk[] };

function queryText(query: Query): string {
  return (query.queryChunks ?? [])
    .flatMap((chunk) => (Array.isArray(chunk.value) ? chunk.value : []))
    .map((part) => String(part))
    .join('');
}

function createDb(options: {
  relsTableExists: boolean;
  eventColumns: string[];
  counts?: Record<string, number>;
  sentDates?: string[];
}) {
  const run = vi.fn().mockImplementation((query: Query) => {
    const text = queryText(query);
    if (text.includes('sqlite_master')) {
      return Promise.resolve({
        rows: options.relsTableExists ? [{ 1: 1 }] : [],
      });
    }
    if (text.includes('PRAGMA table_info')) {
      return Promise.resolve({
        rows: options.eventColumns.map((name) => ({ name })),
      });
    }
    if (text.includes('SELECT invitation_sent_at FROM rsvp_events')) {
      return Promise.resolve({
        rows: (options.sentDates ?? []).map((value) => ({
          invitation_sent_at: value,
        })),
      });
    }
    const matched = Object.entries(options.counts ?? {}).find(([fragment]) =>
      text.includes(fragment),
    );
    return Promise.resolve({ rows: [{ count: matched?.[1] ?? 0 }] });
  });
  const calls = () =>
    run.mock.calls.map(([query]) => queryText(query as Query));
  return { calls, db: { db: { run } } as never };
}

const columns = [
  'id',
  'match_id',
  'invitation_status',
  'guest_list_visibility',
  'invitation_sent_at',
];

describe('RSVP reconciliation guard', () => {
  it.each([
    [
      'unexpected relationships',
      'COUNT(*) AS count FROM rsvp_events_rels WHERE path',
    ],
    ['unresolved organizers', 'LEFT JOIN users AS u'],
    [
      'inconsistent status/sent date',
      "invitation_status NOT IN ('draft', 'sent')",
    ],
  ])('does not change schema if %s is unresolved', async (_label, fragment) => {
    const { calls, db } = createDb({
      relsTableExists: true,
      eventColumns: columns,
      counts: { [fragment]: 1 },
    });
    await expect(up(db)).rejects.toThrow('reconciliation');
    expect(calls().some((call) => /DROP|ALTER/.test(call))).toBe(false);
  });

  it('rejects a timestamp the runtime rejects before dropping relationships', async () => {
    const { calls, db } = createDb({
      relsTableExists: true,
      eventColumns: columns,
      sentDates: ['2026-01-01 10:00:00   Z'],
    });
    await expect(up(db)).rejects.toThrow('timestamps');
    expect(calls().some((call) => /DROP|ALTER/.test(call))).toBe(false);
  });

  it('applies schema changes only after all reconciliation guards pass', async () => {
    const { calls, db } = createDb({
      relsTableExists: true,
      eventColumns: columns,
      sentDates: ['2026-01-01T10:00:00Z'],
    });
    await expect(up(db)).resolves.toBeUndefined();
    const queries = calls();
    expect(
      queries.findIndex((call) =>
        call.includes('SELECT invitation_sent_at FROM rsvp_events'),
      ),
    ).toBeLessThan(
      queries.findIndex((call) => call.includes('DROP TABLE rsvp_events_rels')),
    );
    expect(
      queries.some((call) =>
        call.includes('DROP COLUMN guest_list_visibility'),
      ),
    ).toBe(true);
    expect(
      queries.some((call) => call.includes('DROP COLUMN invitation_status')),
    ).toBe(true);
  });

  it.each([
    [
      'relationships table was already dropped',
      ['id', 'match_id', 'invitation_sent_at'],
    ],
    [
      'only the invite status column remains',
      ['id', 'match_id', 'invitation_status'],
    ],
    ['every schema change already committed', ['id', 'match_id']],
  ])('resumes when %s', async (_label, eventColumns) => {
    const { calls, db } = createDb({ relsTableExists: false, eventColumns });
    await expect(up(db)).resolves.toBeUndefined();
    expect(
      calls().some((call) => call.includes('DROP TABLE rsvp_events_rels')),
    ).toBe(false);
  });
});
