import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import { withTransientRetry } from '@/lib/retry';
import { normalizePublicImage } from '@/lib/media-formatting';
import { MATCHES_CACHE_TAG } from '@/payload/collections/revalidation';
import type { Match } from '@/payload-types';
import {
  extractRelationId,
  toFiniteNumberOrNull,
  toNonEmptyStringOrNull,
  toSafeHttpUrl,
} from '@/lib/value-normalization';

export type MatchStatus = 'scheduled' | 'played' | 'postponed' | 'cancelled';

export type PublicVenue = {
  name: string;
  address: string | null;
  mapUrl: string | null;
  image: { src: string; alt: string } | null;
};

export type PublicTeamImage = { src: string; alt: string } | null;

export type PublicMatchSummary = {
  id: string | number;
  title: string;
  date: string;
  status: MatchStatus;
  homeTeamName: string | null;
  awayTeamName: string | null;
  opponentId?: string | null;
  homeTeamImage: PublicTeamImage;
  awayTeamImage: PublicTeamImage;
  homeScore: number | null;
  awayScore: number | null;
  seasonId?: string | null;
  seasonName: string | null;
  leagueName: string | null;
  leagueLogo?: PublicTeamImage;
  venueName: string | null;
  venueAddress?: string | null;
  venueMapUrl?: string | null;
  venueImage?: { src: string; alt: string } | null;
};

export type PublicMatchAppearance = {
  id: string | number;
  name: string;
  shirtNumber: number | null;
  image?: { src: string; alt: string } | null;
};

export type PublicMatchEvent = {
  id: string;
  eventType: 'goal' | 'yellow-card' | 'red-card';
  ownGoal: 'none' | 'goldgetters' | 'opponent';
  minute: number | null;
  playerName: string | null;
  playerImage?: { src: string; alt: string } | null;
  assistPlayerName: string | null;
};

export type PublicMatchDetail = PublicMatchSummary & {
  venue: PublicVenue | null;
  appearances: PublicMatchAppearance[];
  events: PublicMatchEvent[];
  headToHead?: PublicMatchSummary[];
};

function normalizeMatchStatus(value: string | null | undefined): MatchStatus {
  return value === 'played' ||
    value === 'postponed' ||
    value === 'cancelled' ||
    value === 'scheduled'
    ? value
    : 'scheduled';
}

async function resolveNameMap(
  client: Pick<Payload, 'find'>,
  collection: 'teams' | 'seasons' | 'leagues' | 'venues',
  ids: readonly (string | number)[],
): Promise<Record<string, string>> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) {
    return {};
  }

  const result = await withTransientRetry(() =>
    client.find({
      collection,
      where: { id: { in: uniqueIds } },
      select: { name: true },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  );

  return Object.fromEntries(
    result.docs.flatMap((doc) => {
      const name = toNonEmptyStringOrNull(doc.name);
      return name !== null ? [[String(doc.id), name] as const] : [];
    }),
  );
}

async function resolveVenueDetailsMap(
  client: Pick<Payload, 'find'>,
  ids: readonly (string | number)[],
): Promise<Record<string, PublicVenue>> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) {
    return {};
  }

  const result = await withTransientRetry(() =>
    client.find({
      collection: 'venues',
      where: { id: { in: uniqueIds } },
      select: { name: true, address: true, mapUrl: true, image: true },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
  );

  return Object.fromEntries(
    result.docs.flatMap((doc) => {
      const name = toNonEmptyStringOrNull(doc.name);
      return name !== null
        ? [
            [
              String(doc.id),
              {
                name,
                address: toNonEmptyStringOrNull(doc.address),
                mapUrl: toSafeHttpUrl(doc.mapUrl),
                image: normalizePublicImage(doc.image, name),
              },
            ] as const,
          ]
        : [];
    }),
  );
}

async function resolveTeamImageMap(
  client: Pick<Payload, 'find'>,
  ids: readonly (string | number)[],
): Promise<Record<string, PublicTeamImage>> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) {
    return {};
  }
  const result = await withTransientRetry(() =>
    client.find({
      collection: 'teams',
      where: { id: { in: uniqueIds } },
      select: { name: true, logo: true },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
  );
  return Object.fromEntries(
    result.docs.map(
      (doc) =>
        [
          String(doc.id),
          normalizePublicImage(
            doc.logo,
            toNonEmptyStringOrNull(doc.name) ?? 'Teamlogo',
          ),
        ] as const,
    ),
  );
}

async function resolveLeagueDetailsMap(
  client: Pick<Payload, 'find'>,
  ids: readonly (string | number)[],
): Promise<Record<string, { name: string | null; logo: PublicTeamImage }>> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) {
    return {};
  }
  const result = await withTransientRetry(() =>
    client.find({
      collection: 'leagues',
      where: { id: { in: uniqueIds } },
      select: { name: true, logo: true },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
  );
  return Object.fromEntries(
    result.docs.map((doc) => {
      const name = toNonEmptyStringOrNull(doc.name);
      return [
        String(doc.id),
        {
          name,
          logo: normalizePublicImage(doc.logo, name ?? 'Competitielogo'),
        },
      ] as const;
    }),
  );
}

function lookupName(
  map: Record<string, string>,
  relation: string | number | { id: string | number } | null | undefined,
): string | null {
  const id = extractRelationId(relation);
  return id !== null ? (map[String(id)] ?? null) : null;
}

async function getPayloadClient(
  payload?: Pick<Payload, 'find'>,
): Promise<Pick<Payload, 'find'>> {
  if (payload !== undefined) {
    return payload;
  }
  return getPayload({ config: (await import('@/payload.config')).default });
}

async function findPublicMatchesDirect(
  payload?: Pick<Payload, 'find'>,
): Promise<PublicMatchSummary[]> {
  const client = await getPayloadClient(payload);

  const result = await withTransientRetry(() =>
    client.find({
      collection: 'matches',
      select: {
        title: true,
        date: true,
        status: true,
        homeTeam: true,
        awayTeam: true,
        homeScore: true,
        awayScore: true,
        season: true,
        league: true,
        venue: true,
      },
      depth: 0,
      pagination: false,
      sort: '-date',
      overrideAccess: true,
    }),
  );

  const teamIds = result.docs.flatMap((doc) =>
    [extractRelationId(doc.homeTeam), extractRelationId(doc.awayTeam)].filter(
      (id): id is string | number => id !== null,
    ),
  );
  const seasonIds = result.docs
    .map((doc) => extractRelationId(doc.season))
    .filter((id): id is string | number => id !== null);
  const leagueIds = result.docs
    .map((doc) => extractRelationId(doc.league))
    .filter((id): id is string | number => id !== null);
  const venueIds = result.docs
    .map((doc) => extractRelationId(doc.venue))
    .filter((id): id is string | number => id !== null);

  const [teamsById, teamsImagesById, seasonsById, leaguesById, venuesById] =
    await Promise.all([
      resolveNameMap(client, 'teams', teamIds),
      resolveTeamImageMap(client, teamIds),
      resolveNameMap(client, 'seasons', seasonIds),
      resolveLeagueDetailsMap(client, leagueIds),
      resolveVenueDetailsMap(client, venueIds),
    ]);

  return result.docs.flatMap((doc) => {
    const title = toNonEmptyStringOrNull(doc.title);
    const date = toNonEmptyStringOrNull(doc.date);
    if (title === null || date === null) {
      return [];
    }
    const venueId = extractRelationId(doc.venue);
    const venue =
      venueId !== null ? (venuesById[String(venueId)] ?? null) : null;
    const leagueId = extractRelationId(doc.league);
    const league =
      leagueId !== null ? (leaguesById[String(leagueId)] ?? null) : null;

    return [
      {
        id: doc.id,
        title,
        date,
        status: normalizeMatchStatus(doc.status),
        homeTeamName: lookupName(teamsById, doc.homeTeam),
        awayTeamName: lookupName(teamsById, doc.awayTeam),
        homeTeamImage: (() => {
          const id = extractRelationId(doc.homeTeam);
          return id === null ? null : (teamsImagesById[String(id)] ?? null);
        })(),
        awayTeamImage: (() => {
          const id = extractRelationId(doc.awayTeam);
          return id === null ? null : (teamsImagesById[String(id)] ?? null);
        })(),
        homeScore: toFiniteNumberOrNull(doc.homeScore),
        awayScore: toFiniteNumberOrNull(doc.awayScore),
        seasonId: (() => {
          const id = extractRelationId(doc.season);
          return id === null ? null : String(id);
        })(),
        seasonName: lookupName(seasonsById, doc.season),
        leagueName: league?.name ?? null,
        leagueLogo: league?.logo ?? null,
        venueName: venue?.name ?? null,
        venueAddress: venue?.address ?? null,
        venueMapUrl: venue?.mapUrl ?? null,
        venueImage: venue?.image ?? null,
      },
    ];
  });
}

const getCachedPublicMatches = unstable_cache(
  async (): Promise<PublicMatchSummary[]> => findPublicMatchesDirect(),
  ['public-matches'],
  {
    tags: [MATCHES_CACHE_TAG],
    revalidate: 3600,
  },
);

export async function findPublicMatches(
  payload?: Pick<Payload, 'find'>,
): Promise<PublicMatchSummary[]> {
  return payload !== undefined
    ? findPublicMatchesDirect(payload)
    : getCachedPublicMatches();
}

export function normalizeLookupId(rawId: string | number): number | null {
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

async function findPublicMatchByIdDirect(
  lookupId: string | number,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicMatchDetail | null> {
  const client = await getPayloadClient(payload);

  const result = await withTransientRetry(() =>
    client.find({
      collection: 'matches',
      where: { id: { equals: lookupId } },
      select: {
        title: true,
        date: true,
        status: true,
        homeTeam: true,
        awayTeam: true,
        homeScore: true,
        awayScore: true,
        season: true,
        league: true,
        venue: true,
        appearances: true,
        events: true,
      },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    }),
  );

  const doc = result.docs.at(0);
  if (!doc) {
    return null;
  }

  const title = toNonEmptyStringOrNull(doc.title);
  const date = toNonEmptyStringOrNull(doc.date);
  if (title === null || date === null) {
    return null;
  }

  const teamIds = [
    extractRelationId(doc.homeTeam),
    extractRelationId(doc.awayTeam),
  ].filter((id): id is string | number => id !== null);
  const seasonId = extractRelationId(doc.season);
  const leagueId = extractRelationId(doc.league);
  const venueId = extractRelationId(doc.venue);

  const rawAppearances = doc.appearances ?? [];
  const appearanceIds = rawAppearances
    .map((item) => extractRelationId(item))
    .filter((id): id is string | number => id !== null);

  const rawEvents: NonNullable<Match['events']> = doc.events ?? [];
  const eventPlayerIds = rawEvents.flatMap((event) =>
    [
      extractRelationId(event.player),
      extractRelationId(event.assistPlayer),
    ].filter((id): id is string | number => id !== null),
  );

  const allPlayerIds = Array.from(
    new Set([...appearanceIds, ...eventPlayerIds]),
  );

  const [
    teamsById,
    teamsImagesById,
    seasonsById,
    leaguesById,
    venueDoc,
    playersResult,
  ] = await Promise.all([
    resolveNameMap(client, 'teams', teamIds),
    resolveTeamImageMap(client, teamIds),
    resolveNameMap(client, 'seasons', seasonId !== null ? [seasonId] : []),
    resolveLeagueDetailsMap(client, leagueId !== null ? [leagueId] : []),
    venueId !== null
      ? withTransientRetry(() =>
          client.find({
            collection: 'venues',
            where: { id: { equals: venueId } },
            select: { name: true, address: true, mapUrl: true, image: true },
            depth: 1,
            limit: 1,
            overrideAccess: true,
          }),
        ).then((res) => res.docs.at(0) ?? null)
      : Promise.resolve(null),
    allPlayerIds.length > 0
      ? withTransientRetry(() =>
          client.find({
            collection: 'players',
            where: { id: { in: allPlayerIds } },
            select: { name: true, shirtNumber: true, photo: true },
            depth: 1,
            pagination: false,
            overrideAccess: true,
          }),
        )
      : Promise.resolve({ docs: [] }),
  ]);

  const playersById = new Map<string, PublicMatchAppearance>(
    playersResult.docs.flatMap((player) => {
      const name = toNonEmptyStringOrNull(player.name);
      return name !== null
        ? [
            [
              String(player.id),
              {
                id: player.id,
                name,
                shirtNumber: toFiniteNumberOrNull(player.shirtNumber),
                image: normalizePublicImage(player.photo, name),
              } satisfies PublicMatchAppearance,
            ] as const,
          ]
        : [];
    }),
  );

  const venueName = venueDoc ? toNonEmptyStringOrNull(venueDoc.name) : null;
  const venue: PublicVenue | null =
    venueDoc && venueName !== null
      ? {
          name: venueName,
          address: toNonEmptyStringOrNull(venueDoc.address),
          mapUrl: toSafeHttpUrl(venueDoc.mapUrl),
          image: normalizePublicImage(venueDoc.image, venueName),
        }
      : null;

  const appearances: PublicMatchAppearance[] = appearanceIds.flatMap((id) => {
    const player = playersById.get(String(id));
    return player ? [player] : [];
  });

  const events: PublicMatchEvent[] = rawEvents.map((eventRecord, index) => {
    const eventType = eventRecord.eventType;
    const ownGoal = eventRecord.ownGoal;
    const playerId = extractRelationId(eventRecord.player);
    const assistPlayerId = extractRelationId(eventRecord.assistPlayer);

    return {
      id: eventRecord.id ?? `event-${index}`,
      eventType,
      ownGoal,
      minute: toFiniteNumberOrNull(eventRecord.minute),
      playerName:
        playerId !== null
          ? (playersById.get(String(playerId))?.name ?? null)
          : null,
      playerImage:
        playerId !== null
          ? (playersById.get(String(playerId))?.image ?? null)
          : null,
      assistPlayerName:
        assistPlayerId !== null
          ? (playersById.get(String(assistPlayerId))?.name ?? null)
          : null,
    };
  });

  const homeTeamName = lookupName(teamsById, doc.homeTeam);
  const awayTeamName = lookupName(teamsById, doc.awayTeam);
  const isHomeGoldgetters = Boolean(
    homeTeamName && /goldgetters/i.test(homeTeamName),
  );
  const isAwayGoldgetters = Boolean(
    awayTeamName && /goldgetters/i.test(awayTeamName),
  );
  const opponentName = (() => {
    if (isHomeGoldgetters) {
      return awayTeamName;
    }
    if (isAwayGoldgetters) {
      return homeTeamName;
    }
    return null;
  })();

  const headToHead: PublicMatchSummary[] = opponentName
    ? (await findPublicMatchesDirect(client))
        .filter((candidate) => {
          if (
            candidate.status !== 'played' ||
            candidate.homeScore === null ||
            candidate.awayScore === null
          ) {
            return false;
          }
          const normalizedOpponent = opponentName.trim().toLowerCase();
          const home = candidate.homeTeamName?.trim().toLowerCase() ?? '';
          const away = candidate.awayTeamName?.trim().toLowerCase() ?? '';
          return home === normalizedOpponent || away === normalizedOpponent;
        })
        .sort((first, second) => second.date.localeCompare(first.date))
    : [];

  return {
    id: doc.id,
    title,
    date,
    status: normalizeMatchStatus(doc.status),
    homeTeamName,
    awayTeamName,
    opponentId: (() => {
      const homeId = extractRelationId(doc.homeTeam);
      const awayId = extractRelationId(doc.awayTeam);
      if (isHomeGoldgetters && awayId !== null) {
        return String(awayId);
      }
      if (isAwayGoldgetters && homeId !== null) {
        return String(homeId);
      }
      return null;
    })(),
    homeTeamImage: (() => {
      const id = extractRelationId(doc.homeTeam);
      return id === null ? null : (teamsImagesById[String(id)] ?? null);
    })(),
    awayTeamImage: (() => {
      const id = extractRelationId(doc.awayTeam);
      return id === null ? null : (teamsImagesById[String(id)] ?? null);
    })(),
    homeScore: toFiniteNumberOrNull(doc.homeScore),
    awayScore: toFiniteNumberOrNull(doc.awayScore),
    seasonName: lookupName(seasonsById, doc.season),
    leagueName: leagueId !== null ? leaguesById[String(leagueId)].name : null,
    leagueLogo: leagueId !== null ? leaguesById[String(leagueId)].logo : null,
    venueName,
    venue,
    venueImage: venue?.image ?? null,
    appearances,
    events,
    headToHead,
  };
}

const getCachedPublicMatchById = unstable_cache(
  async (lookupId: string | number): Promise<PublicMatchDetail | null> =>
    findPublicMatchByIdDirect(lookupId),
  ['public-match-detail'],
  {
    tags: [MATCHES_CACHE_TAG],
    revalidate: 3600,
  },
);

export async function findPublicMatchById(
  rawId: string | number,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicMatchDetail | null> {
  const lookupId = normalizeLookupId(rawId);
  if (lookupId === null) {
    return null;
  }

  return payload !== undefined
    ? findPublicMatchByIdDirect(lookupId, payload)
    : getCachedPublicMatchById(lookupId);
}
