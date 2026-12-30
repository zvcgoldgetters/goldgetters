import { describe, expect, it } from 'vitest';
import {
  buildTopThreeMedalMap,
  clampRatio,
  computeGoalBalanceMetrics,
  computeGoalDiffRatio,
  computeOutcomePercentage,
  computePlayerTableMetrics,
  computeRatio,
  computeVenueTableMetrics,
  formatAverage,
  formatPerMatchAverage,
  formatNegativeHeatmapBg,
  formatOpponentLastMatchDate,
  formatPositiveHeatmapBg,
  formatShortDate,
  formatWinPercentage,
  getMedalForValue,
  mapMinuteDistributionData,
  sortPlayers,
  sortVenues,
  type PlayerStatsInput,
  type VenueStatsInput,
} from './statistics-presentation';

const samplePlayers: PlayerStatsInput[] = [
  {
    playerId: 1,
    playerName: 'Jan Janssens',
    shirtNumber: 9,
    appearances: 10,
    goals: 8,
    assists: 4,
    yellowCards: 1,
    redCards: 0,
  },
  {
    playerId: 2,
    playerName: 'Bram Peeters',
    shirtNumber: 7,
    appearances: 5,
    goals: 5,
    assists: 2,
    yellowCards: 0,
    redCards: 0,
  },
  {
    playerId: 3,
    playerName: 'Koen Maes',
    shirtNumber: null,
    appearances: 8,
    goals: 0,
    assists: 1,
    yellowCards: 2,
    redCards: 1,
  },
];

const sampleVenues: VenueStatsInput[] = [
  {
    venueId: 1,
    venueName: 'Sporthal A',
    matchCount: 10,
    wins: 7,
    draws: 1,
    losses: 2,
    goalsFor: 30,
    goalsAgainst: 15,
    lastPlayedAt: '2026-03-14',
  },
  {
    venueId: 2,
    venueName: 'Sporthal B',
    matchCount: 4,
    wins: 1,
    draws: 0,
    losses: 3,
    goalsFor: 8,
    goalsAgainst: 14,
    lastPlayedAt: null,
  },
];

describe('statistics-presentation helpers', () => {
  it('formats averages, percentages, and short dates', () => {
    expect(formatAverage(5, 2)).toBe('2.50');
    expect(formatAverage(5, 0)).toBe('0.00');
    expect(formatPerMatchAverage(3, 2)).toBe('1,5');
    expect(formatPerMatchAverage(3, 0)).toBe('—');
    expect(formatWinPercentage(3, 4)).toBe('75%');
    expect(formatWinPercentage(0, 0)).toBe('0%');
    expect(formatShortDate('2026-03-14')).toBe('14/03/26');
    expect(formatShortDate(null)).toBe('—');
    expect(formatOpponentLastMatchDate('2026-03-14')).toBe('14/03/2026');
    expect(formatOpponentLastMatchDate(null)).toBe('—');
  });

  it('computes ratios, clamped values, and heatmap colors', () => {
    expect(computeRatio(5, 10)).toBe(0.5);
    expect(computeRatio(5, 0)).toBeUndefined();
    expect(computeGoalDiffRatio(4, 8, 6)).toBe(0.5);
    expect(computeGoalDiffRatio(-3, 8, 6)).toBe(0.5);
    expect(computeGoalDiffRatio(0, 8, 6)).toBeUndefined();
    expect(clampRatio(1.5)).toBe(1);
    expect(clampRatio(-0.2)).toBe(0);
    expect(formatPositiveHeatmapBg(0)).toMatch(/^rgba\(/);
    expect(formatNegativeHeatmapBg(1)).toMatch(/^rgba\(/);
  });

  it('builds top-3 medal maps and skips non-positive values', () => {
    const medals = buildTopThreeMedalMap([8, 5, 5, 2, 0]);
    expect(getMedalForValue(8, medals)).toBe('gold');
    expect(getMedalForValue(5, medals)).toBe('silver');
    expect(getMedalForValue(2, medals)).toBe('bronze');
    expect(getMedalForValue(0, medals)).toBeUndefined();
  });

  it('sorts players and venues deterministically', () => {
    expect(
      sortPlayers(samplePlayers, 'goalsAvg', 'desc').map(
        (player) => player.playerId,
      ),
    ).toEqual([2, 1, 3]);
    expect(
      sortPlayers(samplePlayers, 'playerName', 'asc').map(
        (player) => player.playerId,
      ),
    ).toEqual([2, 1, 3]);
    expect(
      sortVenues(sampleVenues, 'lastPlayedAt', 'asc').map(
        (venue) => venue.venueId,
      ),
    ).toEqual([1, 2]);
  });

  it('computes player and venue table metrics', () => {
    const playerMetrics = computePlayerTableMetrics(samplePlayers);
    expect(playerMetrics.maxValues.goals).toBe(8);
    expect(playerMetrics.maxValues.total).toBe(12);
    expect(playerMetrics.medalMaps.goals.get(8)).toBe('gold');

    const venueMetrics = computeVenueTableMetrics(sampleVenues);
    expect(venueMetrics.maxValues.positiveGoalDiff).toBe(15);
    expect(venueMetrics.maxValues.negativeGoalDiff).toBe(6);
    expect(venueMetrics.medalMaps.wins.get(7)).toBe('gold');
  });

  it('computes chart metrics for outcomes, goal balance, and minute buckets', () => {
    expect(computeOutcomePercentage(3, 6)).toBe(50);
    expect(computeOutcomePercentage(3, 0)).toBe(0);

    expect(
      computeGoalBalanceMetrics({
        matchCount: 4,
        goalsFor: 10,
        goalsAgainst: 6,
      }),
    ).toEqual({
      goalDiff: 4,
      formattedDiff: '+4',
      avgFor: '2.50',
      avgAgainst: '1.50',
      hasGoals: true,
      forPct: 63,
      againstPct: 37,
    });

    expect(
      mapMinuteDistributionData([{ label: '0-10', scored: 3, conceded: 1 }]),
    ).toEqual([
      {
        label: '0-10',
        scoredRegular: 3,
        scoredOwnGoal: 0,
        concededRegular: 1,
        concededOwnGoal: 0,
      },
    ]);
  });
});
