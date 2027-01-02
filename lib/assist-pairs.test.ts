import { describe, expect, it } from 'vitest';
import {
  aggregateAssistPairs,
  buildAssistMatrixModel,
  buildReciprocalDuos,
  getMatrixHeatIntensity,
  getPlayerAssistPartners,
  getShortDisplayName,
  getSplitPercentages,
} from '@/lib/assist-pairs';

describe('assist-pairs', () => {
  it('aggregates directed pairs and unassisted diagonal goals, ignoring own goals and self-assists', () => {
    const pairs = aggregateAssistPairs([
      { eventType: 'goal', ownGoal: 'none', playerId: 1, assistPlayerId: 2 },
      { eventType: 'goal', ownGoal: 'none', playerId: 1, assistPlayerId: 2 },
      { eventType: 'goal', ownGoal: 'none', playerId: 2, assistPlayerId: 1 },
      {
        eventType: 'goal',
        ownGoal: 'goldgetters',
        playerId: 1,
        assistPlayerId: 2,
      },
      { eventType: 'goal', ownGoal: 'none', playerId: 1, assistPlayerId: 1 },
      {
        eventType: 'yellow-card',
        ownGoal: 'none',
        playerId: 1,
        assistPlayerId: 2,
      },
      { eventType: 'goal', ownGoal: 'none', playerId: 1, assistPlayerId: null },
    ]);

    expect(pairs).toEqual([
      { passerId: '2', scorerId: '1', count: 2 },
      { passerId: '1', scorerId: '1', count: 1 },
      { passerId: '1', scorerId: '2', count: 1 },
    ]);
  });

  it('derives combined assist partners for a single player including historical teammates', () => {
    const pairs = aggregateAssistPairs([
      { eventType: 'goal', ownGoal: 'none', playerId: 10, assistPlayerId: 20 },
      { eventType: 'goal', ownGoal: 'none', playerId: 10, assistPlayerId: 20 },
      { eventType: 'goal', ownGoal: 'none', playerId: 20, assistPlayerId: 10 },
      { eventType: 'goal', ownGoal: 'none', playerId: 30, assistPlayerId: 10 },
      {
        eventType: 'goal',
        ownGoal: 'none',
        playerId: 10,
        assistPlayerId: null,
      },
    ]);

    const nameMap = new Map([
      ['10', 'Robin'],
      ['20', 'Bjorn'],
      ['30', 'Oud-speler'],
    ]);

    expect(getPlayerAssistPartners(pairs, 10, nameMap)).toEqual([
      {
        partnerId: '20',
        partnerName: 'Bjorn',
        assistedBy: 2,
        assistsGiven: 1,
        total: 3,
      },
      {
        partnerId: '30',
        partnerName: 'Oud-speler',
        assistedBy: 0,
        assistsGiven: 1,
        total: 1,
      },
    ]);
  });

  it('builds reciprocal duos, matrix model, heat intensity, and split helpers', () => {
    const duos = buildReciprocalDuos([
      {
        passerId: '1',
        passerName: 'Jan Janssens',
        scorerId: '2',
        scorerName: 'Piet Peeters',
        count: 3,
      },
      {
        passerId: '2',
        passerName: 'Piet Peeters',
        scorerId: '1',
        scorerName: 'Jan Janssens',
        count: 1,
      },
      {
        passerId: '1',
        passerName: 'Jan Janssens',
        scorerId: '1',
        scorerName: 'Jan Janssens',
        count: 5,
      },
    ]);
    expect(duos).toHaveLength(1);
    expect(duos[0]).toMatchObject({
      key: '1::2',
      firstToSecond: 3,
      secondToFirst: 1,
      total: 4,
      rank: 1,
      isTied: false,
      sharePercent: 100,
    });

    const matrix = buildAssistMatrixModel(
      [
        {
          passerId: '2',
          passerName: 'Piet Peeters',
          scorerId: '1',
          scorerName: 'Jan Janssens',
          count: 4,
        },
      ],
      [
        { id: '1', name: 'Jan Janssens' },
        { id: '2', name: 'Piet Peeters' },
      ],
    );
    expect(matrix.sortedPlayers.map(([id]) => id)).toEqual(['1', '2']);
    expect(matrix.counts.get('2->1')).toBe(4);
    expect(matrix.maxCount).toBe(4);

    expect(getMatrixHeatIntensity(0, 4, 6)).toBe(0);
    expect(getMatrixHeatIntensity(4, 4, 6)).toBe(5);
    expect(getSplitPercentages(3, 1)).toEqual({
      firstPercent: 75,
      secondPercent: 25,
    });
    expect(getShortDisplayName('Jan Janssens')).toBe('Jan');
  });
});
