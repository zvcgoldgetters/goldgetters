import {
  extractRelationId,
  toNonEmptyStringOrNull,
} from '@/lib/value-normalization';
import { unstable_cache } from 'next/cache';
import { normalizePublicImage } from '@/payload/media-formatting';
import { withTransientRetry } from '@/lib/retry';
import {
  computeAssistPairsForMatches,
  computeGoalMinuteBuckets,
  computeResultsSummary,
  computeVenueStats,
  deriveStatisticsFromMatches,
  mapSummaryPlayers,
  type GoalMinuteBucket,
  type MatchOutcomeSummary,
  type PublicAssistPairRow,
  type PublicPlayerStatsRow,
  type PublicSeasonOption,
  type PublicStatisticsData,
  type PublicVenueStatsRow,
} from '@/lib/statistics';
import config from '@/payload.config';
import { STATISTICS_CACHE_TAG } from '@/payload/collections/revalidation';
import { getPayload, type Payload, type Where } from 'payload';
import {
  mapEnrichedMatches,
  mapGoldgettersTeamIds,
  mapLeagueMetaById,
  mapPlayerMetaById,
  mapSeasonOptions,
  mapVenueMetaById,
} from './mappers';
import {
  computeOpponentHeadToHead,
  computeOpponentStats,
  type OpponentHeadToHeadStats,
  type PublicOpponentStatsRow,
} from './opponent-stats';

export type {
  OpponentHeadToHeadStats,
  PublicOpponentStatsRow,
} from './opponent-stats';

export type OpponentMediaImage = {
  src: string;
  alt: string;
  focalX?: number | null;
  focalY?: number | null;
};

export type PublicOpponentMatchRow = {
  id: string;
  date: string | null;
  venueName: string | null;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  opponentAtHome: boolean;
  outcome: 'W' | 'G' | 'V';
};

export type PublicOpponentDetail = {
  id: string;
  slug: string;
  name: string;
  website: string | null;
  photo: OpponentMediaImage | null;
  logo: OpponentMediaImage | null;
  stats: OpponentHeadToHeadStats;
  matches: PublicOpponentMatchRow[];
};

export type {
  GoalMinuteBucket,
  MatchOutcomeSummary,
  PublicAssistPairRow,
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
  ['public-statistics-v2'],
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
        select: { name: true, slug: true, logo: true },
        depth: 1,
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
  const teamSlugsById = new Map(
    teamsResult.docs.map((team) => [
      String(team.id),
      toNonEmptyStringOrNull(team.slug),
    ]),
  );
  const teamLogosById = new Map(
    teamsResult.docs.map((team) => {
      const name = toNonEmptyStringOrNull(team.name) ?? 'Onbekend';
      return [
        String(team.id),
        normalizePublicImage(
          team.logo as Parameters<typeof normalizePublicImage>[0],
          `Logo ${name}`,
        ),
      ] as const;
    }),
  );

  return computeOpponentStats(
    mapEnrichedMatches(matchesResult.docs, new Map()),
    mapGoldgettersTeamIds(teamsResult.docs),
    teamNamesById,
    teamSlugsById,
    teamLogosById,
  );
}

function normalizeWebsiteUrl(value: unknown): string | null {
  const raw = toNonEmptyStringOrNull(value);
  if (raw === null) {
    return null;
  }
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(raw);
  if (hasScheme && !/^https?:\/\//i.test(raw)) {
    return null;
  }
  try {
    const parsed = new URL(hasScheme ? raw : `https://${raw}`);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export async function findPublicOpponentSlugs(
  payload?: Payload,
): Promise<string[]> {
  try {
    const opponents = await findPublicOpponentStatistics(payload);
    return opponents.map(
      (opponent) => opponent.opponentSlug || opponent.opponentId,
    );
  } catch {
    return [];
  }
}

const getCachedPublicOpponentDetail = unstable_cache(
  async (slugOrId: string): Promise<PublicOpponentDetail | null> =>
    findPublicOpponentDetailDirect(slugOrId),
  ['public-opponent-detail-with-results'],
  {
    tags: [STATISTICS_CACHE_TAG],
    revalidate: 3600,
  },
);

export async function findPublicOpponentDetail(
  slugOrId: string,
  payload?: Payload,
): Promise<PublicOpponentDetail | null> {
  if (payload !== undefined) {
    return findPublicOpponentDetailDirect(slugOrId, payload);
  }
  return getCachedPublicOpponentDetail(slugOrId);
}

async function findPublicOpponentDetailDirect(
  slugOrId: string,
  payload?: Payload,
): Promise<PublicOpponentDetail | null> {
  const normalized = slugOrId.trim();
  if (normalized === '') {
    return null;
  }

  const client = payload ?? (await getPayload({ config }));
  const [teamsResult, matchesResult] = await Promise.all([
    withTransientRetry(() =>
      client.find({
        collection: 'teams',
        select: {
          name: true,
          slug: true,
          website: true,
          image: true,
          logo: true,
        },
        depth: 1,
        pagination: false,
        overrideAccess: true,
      }),
    ),
    withTransientRetry(() =>
      client.find({
        collection: 'matches',
        where: { status: { equals: 'played' } },
        select: {
          date: true,
          homeTeam: true,
          awayTeam: true,
          homeScore: true,
          awayScore: true,
          venue: true,
        },
        depth: 1,
        pagination: false,
        sort: '-date',
        overrideAccess: true,
      }),
    ),
  ]);

  const goldgettersTeamIds = mapGoldgettersTeamIds(teamsResult.docs);
  const teamNamesById = new Map(
    teamsResult.docs.flatMap((team) => {
      const name = toNonEmptyStringOrNull(team.name);
      return name === null ? [] : [[String(team.id), name] as const];
    }),
  );

  const teamDoc = teamsResult.docs.find((team) => {
    const teamId = String(team.id);
    const teamSlug = toNonEmptyStringOrNull(team.slug);
    return (
      !goldgettersTeamIds.has(teamId) &&
      (teamSlug === normalized || teamId === normalized)
    );
  });

  if (!teamDoc) {
    return null;
  }

  const opponentId = String(teamDoc.id);
  const opponentName = toNonEmptyStringOrNull(teamDoc.name);
  if (opponentName === null) {
    return null;
  }

  const opponentSlug = toNonEmptyStringOrNull(teamDoc.slug) ?? opponentId;
  const enrichedMatches = mapEnrichedMatches(matchesResult.docs, new Map());
  const headToHeadMatches = enrichedMatches.filter((match) => {
    const { homeTeamId, awayTeamId } = match;
    if (homeTeamId === null || awayTeamId === null) {
      return false;
    }
    const involvesOpponent =
      homeTeamId === opponentId || awayTeamId === opponentId;
    const involvesGoldgetters =
      goldgettersTeamIds.has(homeTeamId) || goldgettersTeamIds.has(awayTeamId);
    return involvesOpponent && involvesGoldgetters;
  });

  const stats = computeOpponentHeadToHead(
    headToHeadMatches.map((match) => ({
      date: match.date,
      homeTeamId: match.homeTeamId,
      awayTeamId: match.awayTeamId,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
    })),
    goldgettersTeamIds,
  );

  const venueNamesById = new Map(
    matchesResult.docs.flatMap((doc) => {
      if (typeof doc.venue !== 'object' || doc.venue === null) {
        return [];
      }
      const id = extractRelationId(doc.venue);
      const name = toNonEmptyStringOrNull(
        (doc.venue as { name?: unknown }).name,
      );
      return id !== null && name !== null ? [[String(id), name] as const] : [];
    }),
  );

  const matches: PublicOpponentMatchRow[] = headToHeadMatches
    .flatMap<PublicOpponentMatchRow>((match) => {
      if (
        match.homeTeamId === null ||
        match.awayTeamId === null ||
        match.homeScore === null ||
        match.awayScore === null
      ) {
        return [];
      }
      const opponentAtHome = match.homeTeamId === opponentId;
      const goalDifference = opponentAtHome
        ? match.awayScore - match.homeScore
        : match.homeScore - match.awayScore;
      const decisiveOutcome = goalDifference > 0 ? 'W' : 'V';
      return [
        {
          id: String(match.id),
          date: match.date,
          venueName:
            match.venueId !== null
              ? (venueNamesById.get(match.venueId) ?? null)
              : null,
          homeTeamName: teamNamesById.get(match.homeTeamId) ?? 'Onbekend',
          awayTeamName: teamNamesById.get(match.awayTeamId) ?? 'Onbekend',
          homeScore: match.homeScore,
          awayScore: match.awayScore,
          opponentAtHome,
          outcome: goalDifference === 0 ? 'G' : decisiveOutcome,
        },
      ];
    })
    .toSorted((first, second) => {
      if (first.date === null && second.date === null) {
        return 0;
      }
      if (first.date === null) {
        return 1;
      }
      if (second.date === null) {
        return -1;
      }
      return second.date.localeCompare(first.date);
    });

  return {
    id: opponentId,
    slug: opponentSlug,
    name: opponentName,
    website: normalizeWebsiteUrl(teamDoc.website),
    photo: normalizePublicImage(
      teamDoc.image as Parameters<typeof normalizePublicImage>[0],
      `Ploegfoto ${opponentName}`,
    ),
    logo: normalizePublicImage(
      teamDoc.logo as Parameters<typeof normalizePublicImage>[0],
      `Logo ${opponentName}`,
    ),
    stats,
    matches,
  };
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
        select: { name: true, slug: true, logo: true },
        depth: 1,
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
            select: { name: true, shirtNumber: true, photo: true },
            depth: 1,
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
    assistPairsByCategory: {
      competition: computeAssistPairsForMatches(
        competitionMatches,
        playerMetaById,
      ),
      friendly: computeAssistPairsForMatches(friendlyMatches, playerMetaById),
    },
  };
}
