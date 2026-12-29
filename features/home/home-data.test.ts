import { describe, expect, it } from 'vitest';
import type { PublicMatchSummary } from '@/features/matches/data';
import { selectLandingMatchState, selectTopScorers } from './home-selectors';

function makeMatch(overrides: Partial<PublicMatchSummary>): PublicMatchSummary {
  return {
    id: 1,
    title: 'ZVC Goldgetters - FC Test',
    date: '2026-12-30T19:00:00.000Z',
    status: 'scheduled',
    homeTeamName: 'ZVC Goldgetters',
    awayTeamName: 'FC Test',
    homeTeamImage: null,
    awayTeamImage: null,
    homeScore: null,
    awayScore: null,
    seasonName: '2026-2027',
    leagueName: 'JM Silver Liga',
    venueName: 'Sporthal Test',
    ...overrides,
  };
}

const NEXT_MATCH_ID = 12;
const LATER_MATCH_ID = 11;
const THIRD_MATCH_ID = 15;
const FOURTH_MATCH_ID = 16;
const LATEST_RESULT_ID = 13;
const LATEST_PLAYED_ID = 22;

describe('home-data selectors', () => {
  const now = Date.parse('2026-12-29T12:00:00.000Z');

  it('returns latest result as featured alongside up to 3 soonest real scheduled matches', () => {
    const state = selectLandingMatchState(
      [
        makeMatch({
          id: 10,
          title: 'Training',
          date: '2026-12-29T18:00:00.000Z',
        }),
        makeMatch({
          id: FOURTH_MATCH_ID,
          title: 'Fourth Match',
          date: '2027-01-24T19:00:00.000Z',
        }),
        makeMatch({
          id: THIRD_MATCH_ID,
          title: 'Third Match',
          date: '2027-01-17T19:00:00.000Z',
        }),
        makeMatch({
          id: LATER_MATCH_ID,
          title: 'Later Match',
          date: '2027-01-10T19:00:00.000Z',
        }),
        makeMatch({
          id: NEXT_MATCH_ID,
          title: 'Next Match',
          date: '2027-01-02T20:00:00.000Z',
        }),
        makeMatch({
          id: 13,
          status: 'played',
          date: '2026-12-20T20:00:00.000Z',
          homeScore: 5,
          awayScore: 2,
        }),
        makeMatch({
          id: 14,
          status: 'played',
          date: '2026-12-13T20:00:00.000Z',
          homeScore: 3,
          awayScore: 3,
        }),
      ],
      now,
    );

    expect(state.isOffseason).toBe(false);
    expect(state.featuredMatch?.id).toBe(LATEST_RESULT_ID);
    expect(state.latestResult?.id).toBe(LATEST_RESULT_ID);
    expect(state.upcomingMatches.map((match) => match.id)).toEqual([
      NEXT_MATCH_ID,
      LATER_MATCH_ID,
      THIRD_MATCH_ID,
    ]);
    expect(state.recentForm.map((item) => item.outcome)).toEqual(['W', 'G']);
  });

  it('features the soonest scheduled match when no played result exists yet', () => {
    const state = selectLandingMatchState(
      [
        makeMatch({
          id: LATER_MATCH_ID,
          title: 'Later Match',
          date: '2027-01-10T19:00:00.000Z',
        }),
        makeMatch({
          id: NEXT_MATCH_ID,
          title: 'Next Match',
          date: '2027-01-02T20:00:00.000Z',
        }),
      ],
      now,
    );

    expect(state.isOffseason).toBe(false);
    expect(state.featuredMatch?.id).toBe(NEXT_MATCH_ID);
    expect(state.latestResult).toBeNull();
    expect(state.upcomingMatches.map((match) => match.id)).toEqual([
      NEXT_MATCH_ID,
      LATER_MATCH_ID,
    ]);
  });

  it('falls back to latest played match with offseason flag when none scheduled', () => {
    const state = selectLandingMatchState(
      [
        makeMatch({
          id: 21,
          status: 'played',
          date: '2026-11-01T19:00:00.000Z',
          homeScore: 2,
          awayScore: 4,
        }),
        makeMatch({
          id: LATEST_PLAYED_ID,
          status: 'played',
          date: '2026-12-01T19:00:00.000Z',
          homeScore: 6,
          awayScore: 1,
        }),
      ],
      now,
    );

    expect(state.isOffseason).toBe(true);
    expect(state.featuredMatch?.id).toBe(LATEST_PLAYED_ID);
    expect(state.latestResult?.id).toBe(LATEST_PLAYED_ID);
    expect(state.upcomingMatches).toEqual([]);
    expect(state.recentForm.map((item) => item.outcome)).toEqual(['W', 'V']);
  });

  it('ignores played matches with invalid dates', () => {
    const state = selectLandingMatchState(
      [
        makeMatch({
          id: 99,
          status: 'played',
          date: 'not-a-date',
          homeScore: 4,
          awayScore: 1,
        }),
        makeMatch({
          id: LATEST_PLAYED_ID,
          status: 'played',
          date: '2026-12-01T19:00:00.000Z',
          homeScore: 6,
          awayScore: 1,
        }),
      ],
      now,
    );

    expect(state.featuredMatch?.id).toBe(LATEST_PLAYED_ID);
    expect(state.recentForm).toEqual([{ id: LATEST_PLAYED_ID, outcome: 'W' }]);
  });

  it('selects top 3 scorers sorted by goals, assists, then name and ignores zeros', () => {
    const scorers = selectTopScorers({
      players: [
        {
          playerId: 1,
          playerName: 'Nul Speler',
          shirtNumber: 1,
          appearances: 3,
          goals: 0,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
          ownGoals: 0,
        },
        {
          playerId: 2,
          playerName: 'Bram',
          shirtNumber: 8,
          appearances: 4,
          goals: 5,
          assists: 1,
          yellowCards: 0,
          redCards: 0,
          ownGoals: 0,
        },
        {
          playerId: 3,
          playerName: 'Arne',
          shirtNumber: 9,
          appearances: 4,
          goals: 5,
          assists: 3,
          yellowCards: 0,
          redCards: 0,
          ownGoals: 0,
        },
        {
          playerId: 4,
          playerName: 'Dries',
          shirtNumber: 10,
          appearances: 4,
          goals: 7,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
          ownGoals: 0,
        },
        {
          playerId: 5,
          playerName: 'Elias',
          shirtNumber: 11,
          appearances: 4,
          goals: 2,
          assists: 4,
          yellowCards: 0,
          redCards: 0,
          ownGoals: 0,
        },
      ],
    });

    expect(scorers.map((player) => player.playerName)).toEqual([
      'Dries',
      'Arne',
      'Bram',
    ]);
  });
});
