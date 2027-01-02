import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';
import { isGoldgettersTeam, type MatchStatus } from '@/lib/matches';
import { withTransientRetry } from '@/lib/retry';
import { normalizePublicImage } from '@/payload/media-formatting';
import {
  buildAlbumSlug,
  normalizePhotos as normalizeAlbumPhotos,
} from '@/features/albums/data';
import {
  ALBUMS_CACHE_TAG,
  MATCHES_CACHE_TAG,
} from '@/payload/collections/revalidation';
import type { Match } from '@/payload-types';
import {
  extractRelationId,
  normalizeLookupId,
  toFiniteNumberOrNull,
  toNonEmptyStringOrNull,
  toSafeHttpUrl,
} from '@/lib/value-normalization';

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
  homeTeamId?: string | null;
  homeTeamSlug?: string | null;
  homeTeamName: string | null;
  awayTeamId?: string | null;
  awayTeamSlug?: string | null;
  awayTeamName: string | null;
  opponentId?: string | null;
  opponentSlug?: string | null;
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
  playerId?: string | null;
  playerName: string | null;
  playerImage?: { src: string; alt: string } | null;
  assistPlayerId?: string | null;
  assistPlayerName: string | null;
};

export type PublicMatchAlbum = {
  id: string | number;
  slug: string;
  title: string;
  eventDate: string | null;
  photoCount: number;
  coverImage: { src: string; alt: string } | null;
};

export type PublicMatchDetail = PublicMatchSummary & {
  venue: PublicVenue | null;
  appearances: PublicMatchAppearance[];
  events: PublicMatchEvent[];
  albums?: PublicMatchAlbum[];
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

type PublicTeamMeta = {
  id: string;
  name: string | null;
  slug: string | null;
  image: PublicTeamImage;
};

async function resolveNameMap(
  client: Pick<Payload, 'find'>,
  collection: 'seasons' | 'leagues' | 'venues',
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

async function resolveTeamDetailsMap(
  client: Pick<Payload, 'find'>,
  ids: readonly (string | number)[],
): Promise<Record<string, PublicTeamMeta>> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) {
    return {};
  }
  const result = await withTransientRetry(() =>
    client.find({
      collection: 'teams',
      where: { id: { in: uniqueIds } },
      select: { name: true, slug: true, logo: true },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
  );
  return Object.fromEntries(
    result.docs.map((doc) => {
      const id = String(doc.id);
      const name = toNonEmptyStringOrNull(doc.name);
      return [
        id,
        {
          id,
          name,
          slug: toNonEmptyStringOrNull(doc.slug),
          image: normalizePublicImage(doc.logo, name ?? 'Teamlogo'),
        },
      ] as const;
    }),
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

function lookupTeam(
  map: Record<string, PublicTeamMeta>,
  relation: string | number | { id: string | number } | null | undefined,
): PublicTeamMeta | null {
  const id = extractRelationId(relation);
  return id !== null ? (map[String(id)] ?? null) : null;
}

function buildTeamSummaryFields(
  homeTeam: PublicTeamMeta | null,
  awayTeam: PublicTeamMeta | null,
) {
  return {
    homeTeamId: homeTeam?.id ?? null,
    homeTeamSlug: homeTeam?.slug ?? null,
    homeTeamName: homeTeam?.name ?? null,
    awayTeamId: awayTeam?.id ?? null,
    awayTeamSlug: awayTeam?.slug ?? null,
    awayTeamName: awayTeam?.name ?? null,
    homeTeamImage: homeTeam?.image ?? null,
    awayTeamImage: awayTeam?.image ?? null,
  };
}

function resolveOpponentTeam(
  homeTeam: PublicTeamMeta | null,
  awayTeam: PublicTeamMeta | null,
): PublicTeamMeta | null {
  const isHomeGoldgetters = isGoldgettersTeam(
    homeTeam?.name ?? null,
    homeTeam?.slug ?? null,
  );
  const isAwayGoldgetters = isGoldgettersTeam(
    awayTeam?.name ?? null,
    awayTeam?.slug ?? null,
  );
  if (isHomeGoldgetters && !isAwayGoldgetters) {
    return awayTeam;
  }
  if (isAwayGoldgetters && !isHomeGoldgetters) {
    return homeTeam;
  }
  return null;
}

async function resolveHeadToHeadMatches(
  client: Pick<Payload, 'find'>,
  opponentName: string | null,
): Promise<PublicMatchSummary[]> {
  if (!opponentName) {
    return [];
  }
  const normalizedOpponent = opponentName.trim().toLowerCase();
  return (await findPublicMatchesDirect(client))
    .filter((candidate) => {
      if (
        candidate.status !== 'played' ||
        candidate.homeScore === null ||
        candidate.awayScore === null
      ) {
        return false;
      }
      const home = candidate.homeTeamName?.trim().toLowerCase() ?? '';
      const away = candidate.awayTeamName?.trim().toLowerCase() ?? '';
      return home === normalizedOpponent || away === normalizedOpponent;
    })
    .sort((first, second) => second.date.localeCompare(first.date));
}

function lookupLeague(
  map: Record<string, { name: string | null; logo: PublicTeamImage }>,
  relation: string | number | { id: string | number } | null | undefined,
): { name: string | null; logo: PublicTeamImage } | null {
  const id = extractRelationId(relation);
  return id !== null ? (map[String(id)] ?? null) : null;
}

function lookupVenue(
  map: Record<string, PublicVenue>,
  relation: string | number | { id: string | number } | null | undefined,
): PublicVenue | null {
  const id = extractRelationId(relation);
  return id !== null ? (map[String(id)] ?? null) : null;
}

function formatRelationId(
  relation: string | number | { id: string | number } | null | undefined,
): string | null {
  const id = extractRelationId(relation);
  return id === null ? null : String(id);
}

async function getPayloadClient(
  payload?: Pick<Payload, 'find'>,
): Promise<Pick<Payload, 'find'>> {
  if (payload !== undefined) {
    return payload;
  }
  return getPayload({ config: await getRequestPayloadConfig() });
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

  const [teamsById, seasonsById, leaguesById, venuesById] = await Promise.all([
    resolveTeamDetailsMap(client, teamIds),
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
    const homeTeam = lookupTeam(teamsById, doc.homeTeam);
    const awayTeam = lookupTeam(teamsById, doc.awayTeam);
    const venue = lookupVenue(venuesById, doc.venue);
    const league = lookupLeague(leaguesById, doc.league);

    return [
      {
        id: doc.id,
        title,
        date,
        status: normalizeMatchStatus(doc.status),
        ...buildTeamSummaryFields(homeTeam, awayTeam),
        homeScore: toFiniteNumberOrNull(doc.homeScore),
        awayScore: toFiniteNumberOrNull(doc.awayScore),
        seasonId: formatRelationId(doc.season),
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
  ['public-matches-v2'],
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

function mapPublicVenue(
  venueDoc: {
    name?: string | null;
    address?: string | null;
    mapUrl?: string | null;
    image?: unknown;
  } | null,
): PublicVenue | null {
  if (!venueDoc) {
    return null;
  }
  const venueName = toNonEmptyStringOrNull(venueDoc.name);
  if (venueName === null) {
    return null;
  }
  return {
    name: venueName,
    address: toNonEmptyStringOrNull(venueDoc.address),
    mapUrl: toSafeHttpUrl(venueDoc.mapUrl),
    image: normalizePublicImage(
      venueDoc.image as Parameters<typeof normalizePublicImage>[0],
      venueName,
    ),
  };
}

function mapPublicMatchEvents(
  rawEvents: NonNullable<Match['events']>,
  playersById: Map<string, PublicMatchAppearance>,
): PublicMatchEvent[] {
  return rawEvents.map((eventRecord, index) => {
    const playerId = extractRelationId(eventRecord.player);
    const assistPlayerId = extractRelationId(eventRecord.assistPlayer);
    const player =
      playerId !== null ? playersById.get(String(playerId)) : undefined;
    const assistPlayer =
      assistPlayerId !== null
        ? playersById.get(String(assistPlayerId))
        : undefined;

    return {
      id: eventRecord.id ?? `event-${index}`,
      eventType: eventRecord.eventType,
      ownGoal: eventRecord.ownGoal,
      minute: toFiniteNumberOrNull(eventRecord.minute),
      playerId: player ? String(player.id) : null,
      playerName: player?.name ?? null,
      playerImage: player?.image ?? null,
      assistPlayerId: assistPlayer ? String(assistPlayer.id) : null,
      assistPlayerName: assistPlayer?.name ?? null,
    };
  });
}

async function resolveVenueDoc(
  client: Pick<Payload, 'find'>,
  venueId: string | number | null,
) {
  if (venueId === null) {
    return null;
  }
  return withTransientRetry(() =>
    client.find({
      collection: 'venues',
      where: { id: { equals: venueId } },
      select: { name: true, address: true, mapUrl: true, image: true },
      depth: 1,
      limit: 1,
      overrideAccess: true,
    }),
  ).then((res) => res.docs.at(0) ?? null);
}

async function resolvePlayersById(
  client: Pick<Payload, 'find'>,
  playerIds: readonly (string | number)[],
): Promise<Map<string, PublicMatchAppearance>> {
  if (playerIds.length === 0) {
    return new Map();
  }
  const playersResult = await withTransientRetry(() =>
    client.find({
      collection: 'players',
      where: { id: { in: Array.from(playerIds) } },
      select: { name: true, shirtNumber: true, photo: true },
      depth: 1,
      pagination: false,
      overrideAccess: true,
    }),
  );
  return new Map(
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
}

function extractMatchPlayerIds(doc: {
  appearances?: Match['appearances'];
  events?: Match['events'];
}) {
  const appearanceIds = (doc.appearances ?? [])
    .map((item) => extractRelationId(item))
    .filter((id): id is string | number => id !== null);
  const rawEvents: NonNullable<Match['events']> = doc.events ?? [];
  const eventPlayerIds = rawEvents.flatMap((event) =>
    [
      extractRelationId(event.player),
      extractRelationId(event.assistPlayer),
    ].filter((id): id is string | number => id !== null),
  );
  return {
    appearanceIds,
    rawEvents,
    allPlayerIds: Array.from(new Set([...appearanceIds, ...eventPlayerIds])),
  };
}

async function resolvePublishedMatchAlbums(
  client: Pick<Payload, 'find'>,
  matchId: string | number,
): Promise<PublicMatchAlbum[]> {
  const result = await withTransientRetry(() =>
    client.find({
      collection: 'albums',
      where: {
        and: [
          { match: { equals: matchId } },
          { _status: { equals: 'published' } },
        ],
      },
      select: {
        title: true,
        eventDate: true,
        photos: true,
      },
      draft: false,
      depth: 1,
      pagination: false,
      sort: ['-eventDate', '-id'],
      overrideAccess: true,
    }),
  );

  return result.docs.flatMap((album) => {
    const title = toNonEmptyStringOrNull(album.title);
    if (title === null) {
      return [];
    }
    const photos = normalizeAlbumPhotos(album.photos, title);
    const firstPhoto = photos[0];
    if (!firstPhoto) {
      return [];
    }
    return [
      {
        id: album.id,
        slug: buildAlbumSlug(album.id, title),
        title,
        eventDate: toNonEmptyStringOrNull(album.eventDate),
        photoCount: photos.length,
        coverImage: {
          src: firstPhoto.src,
          alt: firstPhoto.alt,
        },
      },
    ];
  });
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
  const { appearanceIds, rawEvents, allPlayerIds } = extractMatchPlayerIds(doc);

  const [teamsById, seasonsById, leaguesById, venueDoc, playersById, albums] =
    await Promise.all([
      resolveTeamDetailsMap(client, teamIds),
      resolveNameMap(client, 'seasons', seasonId !== null ? [seasonId] : []),
      resolveLeagueDetailsMap(client, leagueId !== null ? [leagueId] : []),
      resolveVenueDoc(client, venueId),
      resolvePlayersById(client, allPlayerIds),
      resolvePublishedMatchAlbums(client, doc.id),
    ]);

  const venue = mapPublicVenue(venueDoc);
  const appearances: PublicMatchAppearance[] = appearanceIds.flatMap((id) => {
    const player = playersById.get(String(id));
    return player ? [player] : [];
  });
  const events = mapPublicMatchEvents(rawEvents, playersById);

  const homeTeam = lookupTeam(teamsById, doc.homeTeam);
  const awayTeam = lookupTeam(teamsById, doc.awayTeam);
  const opponentTeam = resolveOpponentTeam(homeTeam, awayTeam);
  const headToHead = await resolveHeadToHeadMatches(
    client,
    opponentTeam?.name ?? null,
  );
  const league = lookupLeague(leaguesById, doc.league);

  return {
    id: doc.id,
    title,
    date,
    status: normalizeMatchStatus(doc.status),
    ...buildTeamSummaryFields(homeTeam, awayTeam),
    opponentId: opponentTeam?.id ?? null,
    opponentSlug: opponentTeam?.slug ?? null,
    homeScore: toFiniteNumberOrNull(doc.homeScore),
    awayScore: toFiniteNumberOrNull(doc.awayScore),
    seasonName: lookupName(seasonsById, doc.season),
    leagueName: league?.name ?? null,
    leagueLogo: league?.logo ?? null,
    venueName: venue?.name ?? null,
    venue,
    venueImage: venue?.image ?? null,
    appearances,
    events,
    albums,
    headToHead,
  };
}

const getCachedPublicMatchById = unstable_cache(
  async (lookupId: string | number): Promise<PublicMatchDetail | null> =>
    findPublicMatchByIdDirect(lookupId),
  ['public-match-detail-v3'],
  {
    tags: [MATCHES_CACHE_TAG, ALBUMS_CACHE_TAG],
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
