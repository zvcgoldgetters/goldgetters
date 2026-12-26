import type { Payload, PayloadRequest } from 'payload';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveRequestRoles } from '../access/requestRoles';
import { loadFinanceOverview, readSeasonParam } from './loadFinanceOverview';

vi.mock('../access/requestRoles', () => ({
  resolveRequestRoles: vi.fn(),
}));

const mockedResolveRequestRoles = vi.mocked(resolveRequestRoles);

function createMockPayload({
  currentSeason,
  findGlobalError,
  seasons = [
    { id: 10, name: '2024-2025', period: '2024-2025' },
    { id: 11, name: '2025-2026', period: '2025-2026' },
    { id: 12, name: '2026-2027', period: '2026-2027' },
  ],
}: {
  currentSeason?: unknown;
  findGlobalError?: Error;
  seasons?: { id: number | string; name: string; period?: string | null }[];
}) {
  const find = vi.fn(({ collection }: { collection: string }) => {
    if (collection === 'seasons') {
      return Promise.resolve({ docs: seasons });
    }
    return Promise.resolve({ docs: [] });
  });
  const findGlobal = vi.fn(() => {
    if (findGlobalError) {
      return Promise.reject(findGlobalError);
    }
    return Promise.resolve({ currentSeason });
  });

  return {
    find,
    findGlobal,
  } as unknown as Payload;
}

const mockReq = {
  user: { id: 1 },
} as unknown as PayloadRequest;

describe('readSeasonParam', () => {
  it('reads the first season value from admin search params', () => {
    expect(readSeasonParam({ season: '12' })).toBe('12');
    expect(readSeasonParam({ season: ' 12 ' })).toBe('12');
    expect(readSeasonParam({ season: ['7', '8'] })).toBe('7');
  });

  it('reads all explicitly so default current season can be distinguished from all seasons', () => {
    expect(readSeasonParam({ season: 'all' })).toBe('all');
    expect(readSeasonParam({ season: ' ALL ' })).toBe('all');
  });

  it('treats blank, missing, and malformed values as unset season filter', () => {
    expect(readSeasonParam({ season: '  ' })).toBeNull();
    expect(readSeasonParam({ season: [] })).toBeNull();
    expect(readSeasonParam({ season: 12 })).toBeNull();
    expect(readSeasonParam({})).toBeNull();
    expect(readSeasonParam(null)).toBeNull();
    expect(readSeasonParam(undefined)).toBeNull();
    expect(readSeasonParam('12')).toBeNull();
    expect(readSeasonParam(['12'])).toBeNull();
  });
});

describe('loadFinanceOverview season defaults', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedResolveRequestRoles.mockResolvedValue(['treasurer']);
  });

  it('defaults missing or blank season param to club-settings.currentSeason', async () => {
    const payload = createMockPayload({ currentSeason: 11 });

    const missingResult = await loadFinanceOverview({
      payload,
      req: mockReq,
      seasonParam: null,
    });
    const blankResult = await loadFinanceOverview({
      payload,
      req: mockReq,
      seasonParam: '   ',
    });

    expect(missingResult.status).toBe('ok');
    expect(missingResult.data?.selectedSeasonId).toBe('11');
    expect(blankResult.status).toBe('ok');
    expect(blankResult.data?.selectedSeasonId).toBe('11');
  });

  it('falls back to the latest season when currentSeason is unset or findGlobal throws', async () => {
    const unsetPayload = createMockPayload({ currentSeason: null });
    const unsetResult = await loadFinanceOverview({
      payload: unsetPayload,
      req: mockReq,
      seasonParam: null,
    });
    expect(unsetResult.status).toBe('ok');
    expect(unsetResult.data?.selectedSeasonId).toBe('12');

    const errorPayload = createMockPayload({
      findGlobalError: new Error('settings unavailable'),
    });
    const errorResult = await loadFinanceOverview({
      payload: errorPayload,
      req: mockReq,
      seasonParam: null,
    });
    expect(errorResult.status).toBe('ok');
    expect(errorResult.data?.selectedSeasonId).toBe('12');
  });

  it('selects all seasons when seasonParam is explicitly all', async () => {
    const payload = createMockPayload({ currentSeason: 11 });
    const result = await loadFinanceOverview({
      payload,
      req: mockReq,
      seasonParam: 'all',
    });

    expect(result.status).toBe('ok');
    expect(result.data?.selectedSeasonId).toBeNull();
  });

  it('supports string, number, and object { id } currentSeason relation shapes', async () => {
    const stringResult = await loadFinanceOverview({
      payload: createMockPayload({ currentSeason: '10' }),
      req: mockReq,
      seasonParam: null,
    });
    const numberResult = await loadFinanceOverview({
      payload: createMockPayload({ currentSeason: 11 }),
      req: mockReq,
      seasonParam: null,
    });
    const objectResult = await loadFinanceOverview({
      payload: createMockPayload({ currentSeason: { id: 12 } }),
      req: mockReq,
      seasonParam: null,
    });

    expect(stringResult.data?.selectedSeasonId).toBe('10');
    expect(numberResult.data?.selectedSeasonId).toBe('11');
    expect(objectResult.data?.selectedSeasonId).toBe('12');
  });
});

describe('loadFinanceOverview access control', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns canManageFinance true for administrators and treasurers', async () => {
    const payload = createMockPayload({ currentSeason: 11 });

    mockedResolveRequestRoles.mockResolvedValue(['administrator']);
    const adminResult = await loadFinanceOverview({
      payload,
      req: mockReq,
      seasonParam: null,
    });
    expect(adminResult.status).toBe('ok');
    expect(adminResult.data?.canManageFinance).toBe(true);

    mockedResolveRequestRoles.mockResolvedValue(['treasurer']);
    const treasurerResult = await loadFinanceOverview({
      payload,
      req: mockReq,
      seasonParam: null,
    });
    expect(treasurerResult.status).toBe('ok');
    expect(treasurerResult.data?.canManageFinance).toBe(true);
  });

  it('grants read-only access to active players', async () => {
    mockedResolveRequestRoles.mockResolvedValue(['member']);
    const payload = createMockPayload({ currentSeason: 11 });
    const req = {
      payload: {
        count: vi.fn().mockResolvedValue({ totalDocs: 1 }),
      },
      user: { id: 7 },
    } as unknown as PayloadRequest;

    const result = await loadFinanceOverview({
      payload,
      req,
      seasonParam: null,
    });

    expect(result.status).toBe('ok');
    expect(result.data?.canManageFinance).toBe(false);
  });

  it('denies inactive members without a finance role', async () => {
    mockedResolveRequestRoles.mockResolvedValue(['member']);
    const payload = createMockPayload({ currentSeason: 11 });
    const req = {
      payload: {
        count: vi.fn().mockResolvedValue({ totalDocs: 0 }),
      },
      user: { id: 8 },
    } as unknown as PayloadRequest;

    const result = await loadFinanceOverview({
      payload,
      req,
      seasonParam: null,
    });

    expect(result).toEqual({ status: 'forbidden', data: null });
  });
});
