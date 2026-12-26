// @vitest-environment node

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createLocalReq,
  getPayload,
  type Payload,
  type PayloadRequest,
} from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../access/roles';
import { loadFinanceOverview } from './loadFinanceOverview';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'goldgetters-finance-overview-'));
const integrationTestTimeout = 30_000;
const integrationSetupTimeout = 120_000;

type TestUser = {
  collection: 'users';
  createdAt: string;
  email: string;
  id: number;
  roles: UserRole[];
  updatedAt: string;
};

// Assigned by the asynchronous integration setup.
// eslint-disable-next-line functional/no-let
let payload: Payload;
// eslint-disable-next-line functional/no-let
let actors: Record<UserRole, TestUser>;
// eslint-disable-next-line functional/no-let
let seasons: {
  old: { id: number; name: string; period: string | null };
  current: { id: number; name: string; period: string | null };
};
// eslint-disable-next-line functional/no-let
let bookings: {
  currentPaid: { id: number };
  currentPlanned: { id: number };
  currentCancelled: { id: number };
  oldPaid: { id: number };
  undatedOpen: { id: number };
};

async function createUser(
  role: UserRole,
  suffix: string = role,
): Promise<TestUser> {
  const user = await payload.create({
    collection: 'users',
    data: {
      email: `${suffix}@example.test`,
      password: 'TestPassword123!',
      roles: [role],
    },
    overrideAccess: true,
  });

  return {
    ...user,
    collection: 'users',
  };
}

async function requestFor(user?: TestUser): Promise<PayloadRequest> {
  return createLocalReq(user ? { user } : {}, payload);
}

describe('loadFinanceOverview', () => {
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
    execFileSync('npm', ['run', 'migrate'], {
      cwd: repositoryRoot,
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    payload = await getPayload({ config: await config });

    actors = {
      administrator: await createUser('administrator'),
      treasurer: await createUser('treasurer'),
      director: await createUser('director'),
      ['team-manager']: await createUser('team-manager'),
      editor: await createUser('editor'),
      member: await createUser('member', 'linked-player'),
    };

    const player = await payload.create({
      collection: 'players',
      data: {
        name: 'Linked active player',
        status: 'active',
        user: actors.member.id,
      },
      overrideAccess: true,
    });

    // Create the current season first so numeric IDs do not imply chronology.
    const currentSeason = await payload.create({
      collection: 'seasons',
      data: { name: '2026-2027', period: '2026-2027' },
      overrideAccess: true,
    });
    const oldSeason = await payload.create({
      collection: 'seasons',
      data: { name: '2025-2026', period: '2025-2026' },
      overrideAccess: true,
    });
    seasons = {
      old: {
        id: oldSeason.id,
        name: oldSeason.name,
        period: oldSeason.period ?? null,
      },
      current: {
        id: currentSeason.id,
        name: currentSeason.name,
        period: currentSeason.period ?? null,
      },
    };

    const match = await payload.create({
      collection: 'matches',
      data: {
        title: 'Goldgetters - FC Test',
        date: '2026-01-15T00:00:00.000Z',
      },
      overrideAccess: true,
    });

    bookings = {
      currentPaid: await payload.create({
        collection: 'bookings',
        data: {
          season: currentSeason.id,
          category: 'Lidgeld',
          amount: 100,
          status: 'paid',
          date: '2026-01-15T00:00:00.000Z',
          note: 'Member fees',
          player: player.id,
          match: match.id,
        },
        overrideAccess: true,
      }),
      currentPlanned: await payload.create({
        collection: 'bookings',
        data: {
          season: currentSeason.id,
          category: 'Sponsoring',
          amount: 50,
          status: 'planned',
          date: '2026-02-01T00:00:00.000Z',
          note: 'Factuur 2',
        },
        overrideAccess: true,
      }),
      currentCancelled: await payload.create({
        collection: 'bookings',
        data: {
          season: currentSeason.id,
          category: 'Zaalhuur',
          amount: -999,
          status: 'cancelled',
          date: '2026-03-01T00:00:00.000Z',
          note: 'Cancelled hall rental',
        },
        overrideAccess: true,
      }),
      oldPaid: await payload.create({
        collection: 'bookings',
        data: {
          season: oldSeason.id,
          category: 'Lidgeld',
          amount: 40,
          status: 'paid',
          date: '2025-09-01T00:00:00.000Z',
        },
        overrideAccess: true,
      }),
      undatedOpen: await payload.create({
        collection: 'bookings',
        data: {
          category: 'Zaalhuur',
          amount: -20,
          status: 'confirmed',
          note: 'Undated open payment',
        },
        overrideAccess: true,
      }),
    };
  }, integrationSetupTimeout);

  afterAll(async () => {
    await payload.destroy();
    vi.unstubAllEnvs();
    rmSync(directory, { force: true, recursive: true });
  });

  it('returns a finance overview with season filter for treasurer and administrator', async () => {
    const currentSeasonId = String(seasons.current.id);

    const treasurerResult = await loadFinanceOverview({
      payload,
      req: await requestFor(actors.treasurer),
      seasonParam: currentSeasonId,
    });

    expect(treasurerResult.status).toBe('ok');
    if (treasurerResult.status !== 'ok') {
      throw new Error('Expected treasurer overview');
    }

    expect(treasurerResult.data.selectedSeasonId).toBe(currentSeasonId);
    expect(treasurerResult.data.seasons).toEqual([
      {
        id: String(seasons.old.id),
        label: '2025-2026',
        period: '2025-2026',
      },
      {
        id: currentSeasonId,
        label: '2026-2027',
        period: '2026-2027',
      },
    ]);
    expect(treasurerResult.data.overview.totals).toEqual({
      bookingCount: 2,
      cancelledCount: 1,
      expensesPaid: 0,
      incomeReceived: 100,
      openCount: 1,
      openPayable: 0,
      openReceivable: 50,
      paidCount: 1,
      undatedCount: 0,
    });
    expect(treasurerResult.data.overview.balanceOmissions).toEqual({
      unassignedCount: 1,
      unparsedSeasonCount: 0,
    });
    expect(treasurerResult.data.overview.categories).toHaveLength(2);
    expect(
      treasurerResult.data.overview.categories.map(
        ({ category, bookingCount }) => ({ category, bookingCount }),
      ),
    ).toEqual([
      { category: 'Lidgeld', bookingCount: 1 },
      { category: 'Sponsoring', bookingCount: 1 },
    ]);
    const [openPayment] = treasurerResult.data.overview.openPayments;
    expect(treasurerResult.data.overview.openPayments).toHaveLength(1);
    expect(openPayment).toMatchObject({
      id: bookings.currentPlanned.id,
      amount: 50,
      category: 'Sponsoring',
      note: 'Factuur 2',
      status: 'planned',
    });
    expect(openPayment.date).toMatch(/^2026-02-01T/);
    expect(treasurerResult.data.overview.charts).toEqual({
      expenses: { items: [], total: 0 },
      income: {
        items: [{ amount: 100, category: 'Lidgeld', percentage: 100 }],
        total: 100,
      },
    });
    expect(
      treasurerResult.data.overview.ledger.map(
        ({ amount, category, date, id, note, status }) => ({
          amount,
          category,
          date: date?.slice(0, 10) ?? null,
          id,
          note,
          status,
        }),
      ),
    ).toEqual([
      {
        amount: -999,
        category: 'Zaalhuur',
        date: '2026-03-01',
        id: bookings.currentCancelled.id,
        note: 'Cancelled hall rental',
        status: 'cancelled',
      },
      {
        amount: 50,
        category: 'Sponsoring',
        date: '2026-02-01',
        id: bookings.currentPlanned.id,
        note: 'Factuur 2',
        status: 'planned',
      },
      {
        amount: 100,
        category: 'Lidgeld',
        date: '2026-01-15',
        id: bookings.currentPaid.id,
        note: 'Member fees',
        status: 'paid',
      },
    ]);
    const linkedBooking = treasurerResult.data.overview.ledger.find(
      ({ id }) => id === bookings.currentPaid.id,
    );
    expect(linkedBooking?.match).toBe('Goldgetters - FC Test');
    expect(typeof linkedBooking?.matchId).toBe('number');
    expect(linkedBooking?.player).toBe('Linked active player');
    expect(typeof linkedBooking?.playerId).toBe('number');
    expect(
      treasurerResult.data.overview.ledger.every(
        ({ seasonId }) => String(seasonId) === currentSeasonId,
      ),
    ).toBe(true);

    const adminResult = await loadFinanceOverview({
      payload,
      req: await requestFor(actors.administrator),
      seasonParam: 'all',
    });

    expect(adminResult.status).toBe('ok');
    if (adminResult.status !== 'ok') {
      throw new Error('Expected administrator overview');
    }

    expect(adminResult.data.selectedSeasonId).toBeNull();
    expect(adminResult.data.overview.balanceOmissions).toEqual({
      unassignedCount: 0,
      unparsedSeasonCount: 0,
    });
    expect(adminResult.data.overview.totals).toMatchObject({
      bookingCount: 4,
      cancelledCount: 1,
      expensesPaid: 0,
      incomeReceived: 140,
      openCount: 2,
      openPayable: 20,
      openReceivable: 50,
      paidCount: 2,
      undatedCount: 1,
    });
    expect(
      adminResult.data.overview.categories.map(({ category }) => category),
    ).toEqual(['Lidgeld', 'Zaalhuur', 'Sponsoring']);
    expect(adminResult.data.overview.openPayments.map(({ id }) => id)).toEqual([
      bookings.currentPlanned.id,
      bookings.undatedOpen.id,
    ]);
    expect(adminResult.data.overview.charts).toEqual({
      expenses: { items: [], total: 0 },
      income: {
        items: [{ amount: 140, category: 'Lidgeld', percentage: 100 }],
        total: 140,
      },
    });
    expect(
      adminResult.data.overview.ledger.map(({ id, status }) => ({
        id,
        status,
      })),
    ).toEqual([
      { id: bookings.currentCancelled.id, status: 'cancelled' },
      { id: bookings.currentPlanned.id, status: 'planned' },
      { id: bookings.currentPaid.id, status: 'paid' },
      { id: bookings.oldPaid.id, status: 'paid' },
      { id: bookings.undatedOpen.id, status: 'confirmed' },
    ]);
  });

  it('ignores unknown season filters and falls back to all seasons', async () => {
    const result = await loadFinanceOverview({
      payload,
      req: await requestFor(actors.treasurer),
      seasonParam: '999999',
    });

    expect(result.status).toBe('ok');
    if (result.status !== 'ok') {
      throw new Error('Expected treasurer overview');
    }

    expect(result.data.selectedSeasonId).toBeNull();
    expect(result.data.overview.totals.bookingCount).toBe(4);
  });

  it('denies anonymous users before loading finance data', async () => {
    await expect(
      loadFinanceOverview({
        payload,
        req: await requestFor(),
        seasonParam: String(seasons.current.id),
      }),
    ).resolves.toEqual({
      data: null,
      status: 'unauthenticated',
    });
  });

  it.each([
    ['director', 'director'],
    ['team-manager', 'team-manager'],
    ['editor', 'editor'],
  ] as const)(
    'denies non-finance role %s',
    async (_label, role) => {
      await expect(
        loadFinanceOverview({
          payload,
          req: await requestFor(actors[role]),
          seasonParam: String(seasons.current.id),
        }),
      ).resolves.toEqual({ data: null, status: 'forbidden' });
    },
    integrationTestTimeout,
  );

  it('allows an active linked player read-only access matching Bookings read access', async () => {
    const req = await requestFor(actors.member);

    const directlyReadable = await payload.find({
      collection: 'bookings',
      depth: 0,
      overrideAccess: false,
      req,
    });
    expect(directlyReadable.totalDocs).toBe(5);

    const result = await loadFinanceOverview({
      payload,
      req,
      seasonParam: null,
    });
    expect(result.status).toBe('ok');
    expect(result.data?.canManageFinance).toBe(false);
  });

  it('resolves roles from the grant store instead of the request user snapshot', async () => {
    const staleAdministratorSnapshot = {
      ...actors.member,
      roles: ['administrator'] as UserRole[],
    };
    const staleMemberSnapshot = {
      ...actors.treasurer,
      roles: ['member'] as UserRole[],
    };

    const readOnlyResult = await loadFinanceOverview({
      payload,
      req: await requestFor(staleAdministratorSnapshot),
      seasonParam: null,
    });
    expect(readOnlyResult.status).toBe('ok');
    expect(readOnlyResult.data?.canManageFinance).toBe(false);

    const result = await loadFinanceOverview({
      payload,
      req: await requestFor(staleMemberSnapshot),
      seasonParam: null,
    });
    expect(result.status).toBe('ok');
    expect(result.data?.canManageFinance).toBe(true);
  });

  it(
    'loads the complete ledger beyond Payload’s default page size',
    async () => {
      const extraBookingIds = await Array.from(
        { length: 12 },
        (_, index) => index,
      ).reduce<Promise<number[]>>(async (previousIds, index) => {
        const ids = await previousIds;
        const booking = await payload.create({
          collection: 'bookings',
          data: {
            season: seasons.current.id,
            category: 'Sponsoring',
            amount: index + 1,
            status: 'planned',
            date: '2026-04-01T00:00:00.000Z',
            note: `Completeness fixture ${index + 1}`,
          },
          overrideAccess: true,
        });
        return [...ids, booking.id];
      }, Promise.resolve([]));

      const result = await loadFinanceOverview({
        payload,
        req: await requestFor(actors.treasurer),
        seasonParam: 'all',
      });

      expect(result.status).toBe('ok');
      if (result.status !== 'ok') {
        throw new Error('Expected treasurer overview');
      }

      expect(result.data.overview.ledger).toHaveLength(17);
      expect(result.data.overview.ledger.map(({ id }) => id)).toEqual(
        expect.arrayContaining(extraBookingIds),
      );
    },
    integrationTestTimeout,
  );
});
