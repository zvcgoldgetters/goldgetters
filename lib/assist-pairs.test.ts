import { describe, expect, it } from 'vitest';
import {
  aggregateAssistPairs,
  getPlayerAssistPartners,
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
});
