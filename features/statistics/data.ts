import {
  deriveStatisticsFromMatches,
  type MatchEventRecordInput,
  type MatchRecordForStats,
  type TeamStatistics,
} from '@/lib/statistics';
import config from '@/payload.config';
import { getPayload, type Payload } from 'payload';

export type PublicSeasonOption = {
  id: string | number;
  name: string;
};

export type PublicPlayerStatsRow = {
  playerId: string | number;
  playerName: string;
  shirtNumber: number | null;
  appearances: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  ownGoals: number;
};

export type PublicStatisticsData = {
  seasons: PublicSeasonOption[];
  selectedSeasonId: string | null;
  matchCount: number;
  team: TeamStatistics;
  players: PublicPlayerStatsRow[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toNonEmptyStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toFiniteNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function extractRelationId(value: unknown): string | number | null {
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  if (
    isRecord(value) &&
    (typeof value.id === 'string' || typeof value.id === 'number')
  ) {
    return value.id;
  }
  return null;
}

function toMatchEventInput(
  event: Record<string, unknown>,
): MatchEventRecordInput {
  const eventType =
    event.eventType === 'yellow-card' || event.eventType === 'red-card'
      ? event.eventType
      : 'goal';
  const ownGoal =
    event.ownGoal === 'goldgetters' || event.ownGoal === 'opponent'
      ? event.ownGoal
      : 'none';

  return {
    eventType,
    ownGoal,
    player: extractRelationId(event.player),
    assistPlayer: extractRelationId(event.assistPlayer),
  };
}

function comparePlayerRows(
  first: PublicPlayerStatsRow,
  second: PublicPlayerStatsRow,
): number {
  if (first.goals !== second.goals) {
    return second.goals - first.goals;
  }
  if (first.assists !== second.assists) {
    return second.assists - first.assists;
  }
  if (first.appearances !== second.appearances) {
    return second.appearances - first.appearances;
  }
  return first.playerName.localeCompare(second.playerName, 'nl-BE');
}

export async function findPublicStatistics(
  seasonId?: string,
  payload?: Payload,
): Promise<PublicStatisticsData> {
  const client = payload ?? (await getPayload({ config }));

  const [seasonsResult, matchesResult] = await Promise.all([
    client.find({
      collection: 'seasons',
      select: { name: true },
      depth: 0,
      pagination: false,
      sort: '-name',
      overrideAccess: true,
    }),
    client.find({
      collection: 'matches',
      where: { status: { equals: 'played' } },
      select: {
        season: true,
        league: true,
        appearances: true,
        events: true,
      },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ]);

  const seasons: PublicSeasonOption[] = seasonsResult.docs.flatMap((doc) => {
    const name = toNonEmptyStringOrNull(doc.name);
    return name !== null ? [{ id: doc.id, name }] : [];
  });

  const normalizedSeasonParam = toNonEmptyStringOrNull(seasonId);
  const matchedSeason =
    normalizedSeasonParam !== null
      ? seasons.find((item) => String(item.id) === normalizedSeasonParam)
      : undefined;

  const selectedSeasonId = matchedSeason ? String(matchedSeason.id) : null;

  const matchRecords: MatchRecordForStats[] = matchesResult.docs.map((doc) => ({
    id: doc.id,
    season: extractRelationId(doc.season),
    league: extractRelationId(doc.league),
    appearances: Array.isArray(doc.appearances)
      ? doc.appearances.map(extractRelationId)
      : [],
    events: Array.isArray(doc.events)
      ? doc.events.filter(isRecord).map(toMatchEventInput)
      : [],
  }));

  const filteredMatchCount = matchedSeason
    ? matchRecords.filter(
        (match) =>
          String(extractRelationId(match.season)) === String(matchedSeason.id),
      ).length
    : matchRecords.length;

  const summary = deriveStatisticsFromMatches(
    matchRecords,
    matchedSeason ? { seasonId: matchedSeason.id } : undefined,
  );

  const playerIds = Array.from(summary.players.keys());
  const playersResult =
    playerIds.length > 0
      ? await client.find({
          collection: 'players',
          where: { id: { in: playerIds } },
          select: { name: true, shirtNumber: true },
          depth: 0,
          pagination: false,
          overrideAccess: true,
        })
      : { docs: [] };

  const playerMetaById = new Map<
    string,
    { name: string; shirtNumber: number | null }
  >(
    playersResult.docs.flatMap((doc) => {
      const name = toNonEmptyStringOrNull(doc.name);
      return name !== null
        ? [
            [
              String(doc.id),
              {
                name,
                shirtNumber: toFiniteNumberOrNull(doc.shirtNumber),
              },
            ] as const,
          ]
        : [];
    }),
  );

  const players: PublicPlayerStatsRow[] = Array.from(summary.players.entries())
    .flatMap(([playerId, stats]) => {
      const meta = playerMetaById.get(String(playerId));
      if (!meta) {
        return [];
      }
      return [
        {
          playerId,
          playerName: meta.name,
          shirtNumber: meta.shirtNumber,
          appearances: stats.appearances,
          goals: stats.goals,
          assists: stats.assists,
          yellowCards: stats.yellowCards,
          redCards: stats.redCards,
          ownGoals: stats.ownGoals,
        },
      ];
    })
    .toSorted(comparePlayerRows);

  return {
    seasons,
    selectedSeasonId,
    matchCount: filteredMatchCount,
    team: summary.team,
    players,
  };
}
