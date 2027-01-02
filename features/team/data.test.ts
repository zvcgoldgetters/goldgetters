import { describe, expect, it, vi } from 'vitest';
import { findPublicTeamRoster } from './data';

const { readLegacyRoster, findCachedRoster } = vi.hoisted(() => ({
  readLegacyRoster: vi.fn(),
  findCachedRoster: vi.fn(),
}));

vi.mock('next/cache', () => ({
  ['unstable_cache']: (load: () => Promise<unknown>, keys: string[]) => {
    const readFreshRoster = vi.fn<() => Promise<unknown>>();
    readFreshRoster.mockImplementationOnce(async () => {
      const roster = await load();
      readFreshRoster.mockResolvedValue(roster);
      return roster;
    });
    return keys.includes('public-team-roster')
      ? readLegacyRoster
      : readFreshRoster;
  },
}));

vi.mock('payload', () => ({
  getPayload: vi.fn(() => ({ find: findCachedRoster })),
}));

vi.mock('@/payload/config/requestPayloadConfig', () => ({
  getRequestPayloadConfig: () => Promise.resolve({}),
}));

const EXPECTED_FIND_CALLS_WITH_RETRY = 2;

describe('findPublicTeamRoster unit behavior', () => {
  it('retries transient errors and returns sorted public players without raw birth years or private fields', async () => {
    const transientError = Object.assign(new Error('fetch failed'), {
      code: 'ECONNRESET',
    });
    const find = vi
      .fn()
      .mockRejectedValueOnce(transientError)
      .mockResolvedValueOnce({
        docs: [
          {
            id: 1,
            name: 'Zander',
            status: 'active',
            shirtNumber: null,
            position: 'outfield',
            clubRole: 'player',
            licenseStatus: 'player',
            joinedAt: '2021-09-01T00:00:00.000Z',
            birthDate: '1994-05-14T00:00:00.000Z',
            user: { email: 'private@example.invalid' },
          },
          {
            id: 2,
            name: 'Bram',
            status: 'active',
            shirtNumber: 10,
          },
          {
            id: 3,
            name: 'Arne',
            status: 'active',
            shirtNumber: 4,
          },
          {
            id: 4,
            name: 'Rik',
            status: 'reserve',
            shirtNumber: 21,
            position: 'goalkeeper',
            licenseStatus: 'none',
          },
          {
            id: 5,
            name: 'Old Player',
            status: 'inactive',
            shirtNumber: 99,
          },
        ],
      });
    const findGlobal = vi.fn().mockResolvedValueOnce({
      clubName: 'ZVC Goldgetters A',
      currentTeam: {
        id: 10,
        name: 'ZVC Goldgetters A',
        league: { name: 'JM Silver Liga' },
        contactEmail: 'secret@example.invalid',
        contactPhone: '+32470000000',
      },
    });

    const roster = await findPublicTeamRoster({ find, findGlobal });

    expect(find).toHaveBeenCalledTimes(EXPECTED_FIND_CALLS_WITH_RETRY);
    expect(findGlobal).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: 'club-settings',
        depth: 2,
        populate: {
          teams: {
            name: true,
            league: true,
            image: true,
            logo: true,
            kitImage: true,
          },
        },
        overrideAccess: true,
      }),
    );
    expect(roster.corePlayers.map((player) => player.name)).toEqual([
      'Arne',
      'Bram',
      'Zander',
    ]);
    expect(roster.corePlayers[2]?.joinedYear).toBe(2021);
    const query: unknown = find.mock.calls[0][0];
    expect(query).toHaveProperty('select');
    const select: unknown = (query as { select: unknown }).select;
    expect(select).not.toHaveProperty('birthDate');
    expect(select).not.toHaveProperty('licenseStatus');
    [...roster.corePlayers, ...roster.reservePlayers].forEach((player) => {
      expect(player).not.toHaveProperty('birthDate');
      expect(player).not.toHaveProperty('licenseStatus');
      expect(player).not.toHaveProperty('age');
      expect(player).not.toHaveProperty('birthdayDayMonth');
      expect(player).not.toHaveProperty('birthdaySortKey');
    });
    expect(roster).not.toHaveProperty('birthdays');
    expect(roster.reservePlayers[0]?.position).toBe('goalkeeper');
    expect(roster.hero?.teamName).toBe('ZVC Goldgetters A');
    expect(roster.hero?.leagueName).toBe('JM Silver Liga');

    const serialized = JSON.stringify(roster);
    expect(serialized).not.toContain('licenseStatus');
    expect(serialized).not.toContain('private@example.invalid');
    expect(serialized).not.toContain('secret@example.invalid');
    expect(serialized).not.toContain('+32470000000');
    expect(serialized).not.toContain('1994');
  });

  it('bypasses a warm legacy cache containing private reserve data', async () => {
    const player = {
      id: 2,
      name: 'Synthetic Reserve',
      status: 'reserve',
      position: 'goalkeeper',
      licenseStatus: 'player',
    };
    findCachedRoster.mockReset();
    readLegacyRoster.mockReturnValue({
      hero: null,
      corePlayers: [],
      reservePlayers: [player],
    });
    findCachedRoster.mockResolvedValue({ docs: [player] });

    const fresh = await findPublicTeamRoster();
    const warm = await findPublicTeamRoster();

    expect(readLegacyRoster).not.toHaveBeenCalled();
    expect(findCachedRoster).toHaveBeenCalledOnce();
    expect(fresh.reservePlayers).toMatchObject([
      { name: player.name, position: player.position },
    ]);
    expect(warm).toEqual(fresh);
    expect(JSON.stringify(warm)).not.toContain('licenseStatus');
  });

  it('returns empty roster with no teams query when no players exist', async () => {
    const find = vi.fn().mockResolvedValueOnce({ docs: [] });

    const roster = await findPublicTeamRoster({ find });

    expect(find).toHaveBeenCalledTimes(1);
    expect(roster).toEqual({
      hero: null,
      corePlayers: [],
      reservePlayers: [],
    });
  });
});
