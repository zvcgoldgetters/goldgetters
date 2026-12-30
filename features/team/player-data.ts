import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import type { Player } from '@/payload-types';
import { getUtcYear } from '@/lib/date-formatting';
import { normalizePublicImage } from '@/lib/media-formatting';
import { withTransientRetry } from '@/lib/retry';
import { getInitials } from '@/lib/text-formatting';
import {
  extractRelationId,
  toFiniteNumberOrNull,
  toNonEmptyStringOrNull,
} from '@/lib/value-normalization';
import {
  MATCHES_CACHE_TAG,
  TEAM_CACHE_TAG,
} from '@/payload/collections/revalidation';
import type { PublicMediaImage } from './data';
import {
  classifyPlayerStatLeague,
  derivePlayerCategoryStats,
  type PlayerCategoryStats,
  type PlayerMatchInput,
} from './player-stats';

export type PublicDetailPlayerStatus = Extract<
  Player['status'],
  'active' | 'reserve' | 'historical' | 'inactive'
>;

export type PublicPlayerProfile = {
  id: string;
  name: string;
  initials: string;
  status: PublicDetailPlayerStatus;
  shirtNumber: number | null;
  photo: PublicMediaImage | null;
  position: NonNullable<Player['position']> | null;
  clubRole: NonNullable<Player['clubRole']> | null;
  joinedYear: number | null;
};

export type PublicPlayerDetailData = {
  player: PublicPlayerProfile;
  competition: PlayerCategoryStats;
  friendly: PlayerCategoryStats;
};

const ALLOWED_PLAYER_STATUSES: readonly PublicDetailPlayerStatus[] = [
  'active',
  'reserve',
  'historical',
  'inactive',
];

function isPublicDetailStatus(
  value: unknown,
): value is PublicDetailPlayerStatus {
  return (
    typeof value === 'string' &&
    ALLOWED_PLAYER_STATUSES.includes(value as PublicDetailPlayerStatus)
  );
}

export function normalizePlayerLookupId(rawId: string | number): number | null {
  if (typeof rawId === 'number') {
    return Number.isSafeInteger(rawId) && rawId > 0 ? rawId : null;
  }
  const trimmed = rawId.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function emptyCategoryStats(): PlayerCategoryStats {
  return {
    totals: {
      matches: 0,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      teamGoalsPlayed: 0,
      goalsPerMatch: 0,
      assistsPerMatch: 0,
      teamGoalSharePct: null,
      teamAssistSharePct: null,
    },
    seasons: [],
    matches: [],
    assistPartners: [],
    goalTimingBuckets: [],
  };
}

async function getPayloadClient(
  payload?: Pick<Payload, 'find'>,
): Promise<Pick<Payload, 'find'>> {
  if (payload !== undefined) {
    return payload;
  }
  return getPayload({ config: (await import('@/payload.config')).default });
}

async function findPublicPlayerByIdDirect(
  lookupId: number,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicPlayerDetailData | null> {
  const client = await getPayloadClient(payload);

  // Strictly select public fields only — never query licenseStatus, birthDate, user, or email.
  const playerResult = await withTransientRetry(() =>
    client.find({
      collection: 'players',
      where: {
        and: [
          { id: { equals: lookupId } },
          { status: { in: [...ALLOWED_PLAYER_STATUSES] } },
        ],
      },
      select: {
        name: true,
        status: true,
        shirtNumber: true,
        photo: true,
        position: true,
        clubRole: true,
        joinedAt: true,
      },
      depth: 1,
      limit: 1,
      overrideAccess: true,
    }),
  );

  const playerDoc = playerResult.docs.at(0);
  if (!playerDoc || !isPublicDetailStatus(playerDoc.status)) {
    return null;
  }
  const playerName = toNonEmptyStringOrNull(playerDoc.name);
  if (playerName === null) {
    return null;
  }

  const playerId = String(playerDoc.id);
  const player: PublicPlayerProfile = {
    id: playerId,
    name: playerName,
    initials: getInitials(playerName),
    status: playerDoc.status,
    shirtNumber: toFiniteNumberOrNull(playerDoc.shirtNumber),
    photo: normalizePublicImage(playerDoc.photo, playerName),
    position: playerDoc.position ?? null,
    clubRole: playerDoc.clubRole ?? null,
    joinedYear: getUtcYear(playerDoc.joinedAt),
  };

  const [matchesResult, seasonsResult, leaguesResult, teamsResult, allPlayers] =
    await Promise.all([
      withTransientRetry(() =>
        client.find({
          collection: 'matches',
          select: {
            date: true,
            status: true,
            season: true,
            league: true,
            homeTeam: true,
            awayTeam: true,
            homeScore: true,
            awayScore: true,
            appearances: true,
            events: true,
          },
          depth: 0,
          pagination: false,
          sort: '-date',
          overrideAccess: true,
        }),
      ),
      withTransientRetry(() =>
        client.find({
          collection: 'seasons',
          select: { name: true },
          depth: 0,
          pagination: false,
          overrideAccess: true,
        }),
      ),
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
          collection: 'players',
          where: { status: { in: [...ALLOWED_PLAYER_STATUSES] } },
          select: { name: true },
          depth: 0,
          pagination: false,
          overrideAccess: true,
        }),
      ),
    ]);

  const seasonNameById = new Map(
    seasonsResult.docs.flatMap((doc) => {
      const name = toNonEmptyStringOrNull(doc.name);
      return name ? [[String(doc.id), name] as const] : [];
    }),
  );

  const leagueById = new Map(
    leaguesResult.docs.map((doc) => [
      String(doc.id),
      {
        name: toNonEmptyStringOrNull(doc.name),
        type: toNonEmptyStringOrNull(doc.type),
      },
    ]),
  );

  const teamById = new Map(
    teamsResult.docs.map((doc) => [
      String(doc.id),
      {
        name: toNonEmptyStringOrNull(doc.name),
        slug: toNonEmptyStringOrNull(doc.slug),
      },
    ]),
  );

  const playerNameById = new Map(
    allPlayers.docs.flatMap((doc) => {
      const name = toNonEmptyStringOrNull(doc.name);
      return name ? [[String(doc.id), name] as const] : [];
    }),
  );

  const lookupTeamMeta = (
    relation: Parameters<typeof extractRelationId>[0],
  ) => {
    const id = extractRelationId(relation);
    return id !== null ? teamById.get(String(id)) : undefined;
  };

  const buildEvents = (
    rawEvents: (typeof matchesResult.docs)[number]['events'],
  ) =>
    (rawEvents ?? []).map((event) => ({
      eventType: event.eventType,
      ownGoal: event.ownGoal,
      minute: toFiniteNumberOrNull(event.minute),
      playerId: extractRelationId(event.player),
      assistPlayerId: extractRelationId(event.assistPlayer),
    }));

  const buildAppearances = (
    rawAppearances: (typeof matchesResult.docs)[number]['appearances'],
  ) =>
    (rawAppearances ?? []).flatMap((item) => {
      const id = extractRelationId(item);
      return id !== null ? [String(id)] : [];
    });

  const lookupSeasonName = (
    relation: Parameters<typeof extractRelationId>[0],
  ): string | null => {
    const id = extractRelationId(relation);
    return id !== null ? (seasonNameById.get(String(id)) ?? null) : null;
  };

  const toCategorizedMatch = (
    doc: (typeof matchesResult.docs)[number],
  ): {
    category: 'competition' | 'friendly';
    match: PlayerMatchInput;
  } | null => {
    if (doc.status !== 'played') {
      return null;
    }
    const date = toNonEmptyStringOrNull(doc.date);
    if (date === null) {
      return null;
    }
    const leagueId = extractRelationId(doc.league);
    const league =
      leagueId !== null ? leagueById.get(String(leagueId)) : undefined;
    const category = classifyPlayerStatLeague(league ?? {});
    if (category === null) {
      return null;
    }
    const seasonId = extractRelationId(doc.season);
    const homeTeam = lookupTeamMeta(doc.homeTeam);
    const awayTeam = lookupTeamMeta(doc.awayTeam);

    return {
      category,
      match: {
        id: String(doc.id),
        date,
        seasonId: seasonId !== null ? String(seasonId) : null,
        seasonName: lookupSeasonName(doc.season),
        leagueName: league?.name ?? null,
        leagueType: league?.type ?? null,
        homeTeamName: homeTeam?.name ?? null,
        homeTeamSlug: homeTeam?.slug ?? null,
        awayTeamName: awayTeam?.name ?? null,
        awayTeamSlug: awayTeam?.slug ?? null,
        homeScore: toFiniteNumberOrNull(doc.homeScore),
        awayScore: toFiniteNumberOrNull(doc.awayScore),
        appearancePlayerIds: buildAppearances(doc.appearances),
        events: buildEvents(doc.events),
      },
    };
  };

  const { competitionMatches, friendlyMatches } = matchesResult.docs.reduce<{
    competitionMatches: readonly PlayerMatchInput[];
    friendlyMatches: readonly PlayerMatchInput[];
  }>(
    (acc, doc) => {
      const entry = toCategorizedMatch(doc);
      if (entry === null) {
        return acc;
      }
      return entry.category === 'competition'
        ? {
            ...acc,
            competitionMatches: [...acc.competitionMatches, entry.match],
          }
        : { ...acc, friendlyMatches: [...acc.friendlyMatches, entry.match] };
    },
    { competitionMatches: [], friendlyMatches: [] },
  );

  return {
    player,
    competition:
      competitionMatches.length > 0
        ? derivePlayerCategoryStats(
            competitionMatches,
            playerId,
            playerNameById,
          )
        : emptyCategoryStats(),
    friendly:
      friendlyMatches.length > 0
        ? derivePlayerCategoryStats(friendlyMatches, playerId, playerNameById)
        : emptyCategoryStats(),
  };
}

const getCachedPublicPlayerById = unstable_cache(
  async (lookupId: number): Promise<PublicPlayerDetailData | null> =>
    findPublicPlayerByIdDirect(lookupId),
  ['public-player-detail-v1'],
  {
    tags: [TEAM_CACHE_TAG, MATCHES_CACHE_TAG],
    revalidate: 3600,
  },
);

export async function findPublicPlayerById(
  rawId: string | number,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicPlayerDetailData | null> {
  const lookupId = normalizePlayerLookupId(rawId);
  if (lookupId === null) {
    return null;
  }

  return payload !== undefined
    ? findPublicPlayerByIdDirect(lookupId, payload)
    : getCachedPublicPlayerById(lookupId);
}
