import { unstable_cache } from 'next/cache';
import { withTransientRetry } from '@/lib/retry';
import {
  computeGoalMinuteBuckets,
  computeResultsSummary,
  computeVenueStats,
  deriveStatisticsFromMatches,
  mapSummaryPlayers,
  type GoalMinuteBucket,
  type MatchOutcomeSummary,
  type PublicPlayerStatsRow,
  type PublicSeasonOption,
  type PublicStatisticsData,
  type PublicVenueStatsRow,
} from '@/lib/statistics';
import config from '@/payload.config';
import { STATISTICS_CACHE_TAG } from '@/payload/collections/revalidation';
import { getPayload, type Payload, type Where } from 'payload';
import {
  extractRelationId,
  mapEnrichedMatches,
  mapGoldgettersTeamIds,
  mapLeagueMetaById,
  mapPlayerMetaById,
  mapSeasonOptions,
  mapVenueMetaById,
  toNonEmptyStringOrNull,
} from './mappers';
import {
  computeOpponentStats,
  type PublicOpponentStatsRow,
} from './opponent-stats';

export type { PublicOpponentStatsRow } from './opponent-stats';

export type {
  GoalMinuteBucket,
  MatchOutcomeSummary,
  PublicPlayerStatsRow,
  PublicSeasonOption,
  PublicStatisticsData,
  PublicVenueStatsRow,
};

export async function findPublicSeasonParams(
  payload?: Payload,
): Promise<string[]> {
  try {
    const client = payload ?? (await getPayload({ config }));
    const seasonsResult = await withTransientRetry(() =>
      client.find({
        collection: 'seasons',
        select: { name: true },
        depth: 0,
        pagination: false,
        sort: '-name',
        overrideAccess: true,
      }),
    );

    const ids = seasonsResult.docs.flatMap((doc) =>
      toNonEmptyStringOrNull(doc.name) !== null ? [String(doc.id)] : [],
    );
    return ids.length > 0 ? ['all', ...ids] : [];
  } catch {
    return [];
  }
}

const getCachedPublicStatistics = unstable_cache(
  async (seasonId?: string): Promise<PublicStatisticsData> =>
    findPublicStatisticsDirect(seasonId),
  ['public-statistics'],
  {
    tags: [STATISTICS_CACHE_TAG],
    revalidate: 3600,
  },
);

const getCachedPublicOpponentStats = unstable_cache(
  async (): Promise<PublicOpponentStatsRow[]> =>
    findPublicOpponentStatisticsDirect(),
  ['public-opponent-statistics'],
  {
    tags: [STATISTICS_CACHE_TAG],
    revalidate: 3600,
  },
);

export async function findPublicOpponentStatistics(
  payload?: Payload,
): Promise<PublicOpponentStatsRow[]> {
  if (payload !== undefined) {
    return findPublicOpponentStatisticsDirect(payload);
  }
  return getCachedPublicOpponentStats();
}

async function findPublicOpponentStatisticsDirect(
  payload?: Payload,
): Promise<PublicOpponentStatsRow[]> {
  const client = payload ?? (await getPayload({ config }));
  const [teamsResult, matchesResult] = await Promise.all([
    withTransientRetry(() =>
      client.find({
        collection: 'teams',
        select: { name: true, slug: true },
        depth: 0,
        pagination: false,
        overrideAccess: true,
      }),
    ),
    withTransientRetry(() =>
      client.find({
        collection: 'matches',
        where: { status: { equals: 'played' } },
        select: {
          homeTeam: true,
          awayTeam: true,
          homeScore: true,
          awayScore: true,
        },
        depth: 0,
        pagination: false,
        overrideAccess: true,
      }),
    ),
  ]);

  const teamNamesById = new Map(
    teamsResult.docs.flatMap((team) => {
      const name = toNonEmptyStringOrNull(team.name);
      return name === null ? [] : [[String(team.id), name] as const];
    }),
  );

  return computeOpponentStats(
    mapEnrichedMatches(matchesResult.docs, new Map()),
    mapGoldgettersTeamIds(teamsResult.docs),
    teamNamesById,
  );
}

export async function findPublicStatistics(
  seasonId?: string,
  payload?: Payload,
): Promise<PublicStatisticsData> {
  if (payload !== undefined) {
    return findPublicStatisticsDirect(seasonId, payload);
  }
  return getCachedPublicStatistics(seasonId);
}

async function findPublicStatisticsDirect(
  seasonId?: string,
  payload?: Payload,
): Promise<PublicStatisticsData> {
  const client = payload ?? (await getPayload({ config }));

  const seasonsResult = await withTransientRetry(() =>
    client.find({
      collection: 'seasons',
      select: { name: true },
      depth: 0,
      pagination: false,
      sort: '-name',
      overrideAccess: true,
    }),
  );

  const seasons = mapSeasonOptions(seasonsResult.docs);
  const normalizedSeasonParam = toNonEmptyStringOrNull(seasonId);
  const matchedSeason =
    normalizedSeasonParam === 'all'
      ? undefined
      : ((normalizedSeasonParam !== null
          ? seasons.find((item) => String(item.id) === normalizedSeasonParam)
          : undefined) ?? seasons[0]);

  const matchesWhere: Where = matchedSeason
    ? {
        and: [
          { status: { equals: 'played' } },
          { season: { equals: matchedSeason.id } },
        ],
      }
    : { status: { equals: 'played' } };

  const [leaguesResult, teamsResult, matchesResult] = await Promise.all([
    withTransientRetry(() =>
      client.find({
        collection: 'leagues',
        select: { name: true, type: true },
        depth: 0,
        pagination: false,
        overrideAccess: true,
      }),
    ),
    withTransientRetry(() =>
      client.find({
        collection: 'teams',
        select: { name: true, slug: true },
        depth: 0,
        pagination: false,
        overrideAccess: true,
      }),
    ),
    withTransientRetry(() =>
      client.find({
        collection: 'matches',
        where: matchesWhere,
        select: {
          season: true,
          league: true,
          homeTeam: true,
          awayTeam: true,
          venue: true,
          date: true,
          homeScore: true,
          awayScore: true,
          appearances: true,
          events: true,
        },
        depth: 0,
        pagination: false,
        overrideAccess: true,
      }),
    ),
  ]);

  const leagueById = mapLeagueMetaById(leaguesResult.docs);
  const goldgettersTeamIds = mapGoldgettersTeamIds(teamsResult.docs);

  const selectedSeasonId = matchedSeason ? String(matchedSeason.id) : null;
  const enrichedMatches = mapEnrichedMatches(matchesResult.docs, leagueById);
  const filteredMatches = matchedSeason
    ? enrichedMatches.filter(
        (match) =>
          String(extractRelationId(match.season)) === String(matchedSeason.id),
      )
    : enrichedMatches;

  const competitionMatches = filteredMatches.filter(
    (match) => match.category === 'competition',
  );
  const friendlyMatches = filteredMatches.filter(
    (match) => match.category === 'friendly',
  );

  const primaryCompetitionLeagueId = competitionMatches.find(
    (match) => match.leagueId !== null,
  )?.leagueId;
  const divisionName =
    primaryCompetitionLeagueId !== null &&
    primaryCompetitionLeagueId !== undefined
      ? (leagueById.get(primaryCompetitionLeagueId)?.name ?? null)
      : null;

  const seasonFilter = matchedSeason
    ? { seasonId: matchedSeason.id }
    : undefined;
  const summary = deriveStatisticsFromMatches(enrichedMatches, seasonFilter);
  const competitionSummary = deriveStatisticsFromMatches(
    competitionMatches,
    seasonFilter,
  );
  const friendlySummary = deriveStatisticsFromMatches(
    friendlyMatches,
    seasonFilter,
  );

  const playerIds = Array.from(summary.players.keys());
  const venueIds = Array.from(
    new Set(
      filteredMatches.flatMap((match) =>
        match.venueId !== null ? [match.venueId] : [],
      ),
    ),
  );

  const [playersResult, venuesResult] = await Promise.all([
    playerIds.length > 0
      ? withTransientRetry(() =>
          client.find({
            collection: 'players',
            where: { id: { in: playerIds } },
            select: { name: true, shirtNumber: true },
            depth: 0,
            pagination: false,
            overrideAccess: true,
          }),
        )
      : Promise.resolve({ docs: [] }),
    venueIds.length > 0
      ? withTransientRetry(() =>
          client.find({
            collection: 'venues',
            where: { id: { in: venueIds } },
            select: { name: true },
            depth: 0,
            pagination: false,
            overrideAccess: true,
          }),
        )
      : Promise.resolve({ docs: [] }),
  ]);

  const venueMetaById = mapVenueMetaById(venuesResult.docs);
  const playerMetaById = mapPlayerMetaById(playersResult.docs);

  return {
    seasons,
    selectedSeasonId,
    divisionName,
    matchCount: filteredMatches.length,
    team: summary.team,
    players: mapSummaryPlayers(summary.players, playerMetaById),
    playersByCategory: {
      competition: mapSummaryPlayers(
        competitionSummary.players,
        playerMetaById,
      ),
      friendly: mapSummaryPlayers(friendlySummary.players, playerMetaById),
    },
    results: {
      competition: computeResultsSummary(
        filteredMatches,
        'competition',
        goldgettersTeamIds,
      ),
      friendly: computeResultsSummary(
        filteredMatches,
        'friendly',
        goldgettersTeamIds,
      ),
    },
    goalMinutes: computeGoalMinuteBuckets(filteredMatches),
    goalMinutesByCategory: {
      competition: computeGoalMinuteBuckets(competitionMatches),
      friendly: computeGoalMinuteBuckets(friendlyMatches),
    },
    venues: computeVenueStats(
      filteredMatches,
      venueMetaById,
      goldgettersTeamIds,
    ),
    venuesByCategory: {
      competition: computeVenueStats(
        competitionMatches,
        venueMetaById,
        goldgettersTeamIds,
      ),
      friendly: computeVenueStats(
        friendlyMatches,
        venueMetaById,
        goldgettersTeamIds,
      ),
    },
  };
}
