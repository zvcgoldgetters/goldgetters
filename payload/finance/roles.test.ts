import type { AccessArgs } from 'payload';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveRequestRoles } from '../access/requestRoles';
import type { UserRole } from '../access/roles';
import {
  canReadFinance,
  financeNavRoles,
  financeRoles,
  hasFinanceReadAccess,
  hasFinanceRole,
} from './roles';

vi.mock('../access/requestRoles', () => ({
  resolveRequestRoles: vi.fn(),
}));

const mockedResolveRequestRoles = vi.mocked(resolveRequestRoles);

function createAccessArgs(totalDocs: number): AccessArgs {
  return {
    req: {
      payload: {
        count: vi.fn().mockResolvedValue({ totalDocs }),
      },
      user: { id: 42 },
    },
  } as unknown as AccessArgs;
}

describe('finance roles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows only treasurers and administrators for finance management', () => {
    expect(financeRoles).toEqual(['administrator', 'treasurer']);
    expect(financeNavRoles).toEqual(['administrator', 'treasurer', 'member']);
    expect(hasFinanceRole(['administrator'])).toBe(true);
    expect(hasFinanceRole(['treasurer'])).toBe(true);
    expect(hasFinanceRole(['director', 'treasurer'])).toBe(true);
  });

  it('denies other roles, empty role lists, and unresolved grants', () => {
    const deniedRoles: readonly UserRole[][] = [
      ['director'],
      ['editor'],
      ['member'],
      ['team-manager'],
      [],
    ];

    deniedRoles.forEach((roles) => {
      expect(hasFinanceRole(roles)).toBe(false);
    });
    expect(hasFinanceRole(null)).toBe(false);
    expect(hasFinanceRole(undefined)).toBe(false);
  });

  it('allows finance read access for finance roles and active players', async () => {
    mockedResolveRequestRoles.mockResolvedValue(['treasurer']);
    await expect(hasFinanceReadAccess(createAccessArgs(0))).resolves.toBe(true);
    await expect(canReadFinance(createAccessArgs(0))).resolves.toBe(true);

    mockedResolveRequestRoles.mockResolvedValue(['member']);
    await expect(hasFinanceReadAccess(createAccessArgs(1))).resolves.toBe(true);
    await expect(canReadFinance(createAccessArgs(1))).resolves.toBe(true);
  });

  it('denies finance read access for inactive members without finance roles', async () => {
    mockedResolveRequestRoles.mockResolvedValue(['member']);
    await expect(hasFinanceReadAccess(createAccessArgs(0))).resolves.toBe(
      false,
    );
    await expect(canReadFinance(createAccessArgs(0))).resolves.toBe(false);
  });
});
