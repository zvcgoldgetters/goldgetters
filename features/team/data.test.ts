import { describe, expect, it, vi } from 'vitest';
import { findPublicTeamRoster } from './data';

const EXPECTED_FIND_CALLS_WITH_RETRY = 3;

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
            team: 10,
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
            team: { id: 10 },
          },
          {
            id: 3,
            name: 'Arne',
            status: 'active',
            shirtNumber: 4,
            team: 10,
          },
          {
            id: 4,
            name: 'Rik',
            status: 'reserve',
            shirtNumber: 21,
            team: null,
            position: 'goalkeeper',
            licenseStatus: 'none',
          },
          {
            id: 5,
            name: 'Old Player',
            status: 'inactive',
            shirtNumber: 99,
            team: 10,
          },
        ],
      })
      .mockResolvedValueOnce({
        docs: [
          {
            id: 10,
            name: 'ZVC Goldgetters A',
            league: { name: 'JM Silver Liga' },
            contactEmail: 'secret@example.invalid',
            contactPhone: '+32470000000',
          },
        ],
      });

    const roster = await findPublicTeamRoster({ find });

    expect(find).toHaveBeenCalledTimes(EXPECTED_FIND_CALLS_WITH_RETRY);
    expect(roster.corePlayers.map((player) => player.name)).toEqual([
      'Arne',
      'Bram',
      'Zander',
    ]);
    expect(roster.corePlayers[2]?.joinedYear).toBe(2021);
    expect(roster.corePlayers[2]?.birthdayDayMonth).toBe('14/05');
    expect(typeof roster.corePlayers[2]?.age).toBe('number');
    expect(roster.reservePlayers[0]?.position).toBe('goalkeeper');
    expect(roster.reservePlayers[0]?.licenseStatus).toBe('none');
    expect(roster.hero?.teamName).toBe('ZVC Goldgetters A');
    expect(roster.hero?.leagueName).toBe('JM Silver Liga');
    expect(roster.birthdays).toHaveLength(1);
    expect(roster.birthdays?.[0]?.dayMonth).toBe('14/05');

    const serialized = JSON.stringify(roster);
    expect(serialized).not.toContain('private@example.invalid');
    expect(serialized).not.toContain('secret@example.invalid');
    expect(serialized).not.toContain('+32470000000');
    expect(serialized).not.toContain('1994');
  });

  it('uses the player name when imported media has no alt and keeps editorial alt text', async () => {
    const find = vi.fn().mockResolvedValueOnce({
      docs: [
        {
          id: 1,
          name: 'Kern Speler',
          status: 'active',
          shirtNumber: 7,
          team: null,
          position: 'outfield',
          photo: {
            mimeType: 'image/jpeg',
            alt: '',
            filename: 'player-picture.jpg',
            sizes: {
              w960: { filename: 'player-picture-960.jpg' },
            },
          },
        },
        {
          id: 2,
          name: 'Reserve Speler',
          status: 'reserve',
          shirtNumber: null,
          team: null,
          position: 'goalkeeper',
          photo: {
            mimeType: 'image/png',
            alt: 'Eigen reserveportret',
            filename: 'reserve-picture.png',
            sizes: {
              w480: { filename: 'reserve-picture-480.png' },
            },
          },
        },
      ],
    });

    const roster = await findPublicTeamRoster({ find });

    expect(find).toHaveBeenCalledTimes(1);
    expect(roster.corePlayers[0]?.photo).toEqual({
      src: '/api/media/file/player-picture-960.jpg',
      alt: 'Kern Speler',
    });
    expect(roster.reservePlayers[0]?.photo).toEqual({
      src: '/api/media/file/reserve-picture-480.png',
      alt: 'Eigen reserveportret',
    });
  });

  it('skips querying teams when no players have a team relation', async () => {
    const find = vi.fn().mockResolvedValueOnce({ docs: [] });

    const roster = await findPublicTeamRoster({ find });

    expect(find).toHaveBeenCalledTimes(1);
    expect(roster).toEqual({
      hero: null,
      corePlayers: [],
      reservePlayers: [],
      birthdays: [],
    });
  });
});
