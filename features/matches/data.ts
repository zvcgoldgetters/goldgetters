import config from '@/payload.config';
import { getPayload, type Payload } from 'payload';

export type MatchStatus = 'scheduled' | 'played' | 'postponed' | 'cancelled';

export type PublicVenue = {
  name: string;
  address: string | null;
  mapUrl: string | null;
};

export type PublicMatchSummary = {
  id: string | number;
  title: string;
  date: string;
  status: MatchStatus;
  homeTeamName: string | null;
  awayTeamName: string | null;
  homeScore: number | null;
  awayScore: number | null;
  seasonName: string | null;
  leagueName: string | null;
  venueName: string | null;
};

export type PublicMatchAppearance = {
  id: string | number;
  name: string;
  shirtNumber: number | null;
};

export type PublicMatchEvent = {
  id: string;
  eventType: 'goal' | 'yellow-card' | 'red-card';
  ownGoal: 'none' | 'goldgetters' | 'opponent';
  minute: number | null;
  playerName: string | null;
  assistPlayerName: string | null;
  notes: string | null;
};

export type PublicMatchDetail = PublicMatchSummary & {
  venue: PublicVenue | null;
  appearances: PublicMatchAppearance[];
  events: PublicMatchEvent[];
};

const VALID_MATCH_STATUSES: ReadonlySet<string> = new Set([
  'scheduled',
  'played',
  'postponed',
  'cancelled',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractRelationId(value: unknown): string | number | null {
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    (typeof value.id === 'string' || typeof value.id === 'number')
  ) {
    return value.id;
  }
  return null;
}

function toSafeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

function normalizeMatchStatus(value: unknown): MatchStatus {
  return typeof value === 'string' && VALID_MATCH_STATUSES.has(value)
    ? (value as MatchStatus)
    : 'scheduled';
}

function toFiniteNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toNonEmptyStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function resolveNameMap(
  client: Payload,
  collection: 'teams' | 'seasons' | 'leagues' | 'venues',
  ids: readonly (string | number)[],
): Promise<Record<string, string>> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) {
    return {};
  }

  const result = await client.find({
    collection,
    where: { id: { in: uniqueIds } },
    select: { name: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  });

  return Object.fromEntries(
    result.docs.flatMap((doc) => {
      const name = toNonEmptyStringOrNull(doc.name);
      return name !== null ? [[String(doc.id), name] as const] : [];
    }),
  );
}

function lookupName(
  map: Record<string, string>,
  relation: unknown,
): string | null {
  const id = extractRelationId(relation);
  return id !== null ? (map[String(id)] ?? null) : null;
}

export async function findPublicMatches(
  payload?: Payload,
): Promise<PublicMatchSummary[]> {
  const client = payload ?? (await getPayload({ config }));

  const result = await client.find({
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
  });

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
    resolveNameMap(client, 'teams', teamIds),
    resolveNameMap(client, 'seasons', seasonIds),
    resolveNameMap(client, 'leagues', leagueIds),
    resolveNameMap(client, 'venues', venueIds),
  ]);

  return result.docs.flatMap((doc) => {
    const title = toNonEmptyStringOrNull(doc.title);
    const date = toNonEmptyStringOrNull(doc.date);
    if (title === null || date === null) {
      return [];
    }

    return [
      {
        id: doc.id,
        title,
        date,
        status: normalizeMatchStatus(doc.status),
        homeTeamName: lookupName(teamsById, doc.homeTeam),
        awayTeamName: lookupName(teamsById, doc.awayTeam),
        homeScore: toFiniteNumberOrNull(doc.homeScore),
        awayScore: toFiniteNumberOrNull(doc.awayScore),
        seasonName: lookupName(seasonsById, doc.season),
        leagueName: lookupName(leaguesById, doc.league),
        venueName: lookupName(venuesById, doc.venue),
      },
    ];
  });
}

function normalizeLookupId(rawId: string | number): string | number | null {
  if (typeof rawId === 'number') {
    return Number.isInteger(rawId) && rawId > 0 ? rawId : null;
  }
  const trimmed = rawId.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
}

export async function findPublicMatchById(
  rawId: string | number,
  payload?: Payload,
): Promise<PublicMatchDetail | null> {
  const lookupId = normalizeLookupId(rawId);
  if (lookupId === null) {
    return null;
  }

  const client = payload ?? (await getPayload({ config }));

  const result = await client.find({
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
  });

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

  const rawAppearances = Array.isArray(doc.appearances) ? doc.appearances : [];
  const appearanceIds = rawAppearances
    .map((item) => extractRelationId(item))
    .filter((id): id is string | number => id !== null);

  const rawEvents: Record<string, unknown>[] = Array.isArray(doc.events)
    ? doc.events.filter(isRecord)
    : [];
  const eventPlayerIds = rawEvents.flatMap((event) =>
    [
      extractRelationId(event.player),
      extractRelationId(event.assistPlayer),
    ].filter((id): id is string | number => id !== null),
  );

  const allPlayerIds = Array.from(
    new Set([...appearanceIds, ...eventPlayerIds]),
  );

  const [teamsById, seasonsById, leaguesById, venueDoc, playersResult] =
    await Promise.all([
      resolveNameMap(client, 'teams', teamIds),
      resolveNameMap(client, 'seasons', seasonId !== null ? [seasonId] : []),
      resolveNameMap(client, 'leagues', leagueId !== null ? [leagueId] : []),
      venueId !== null
        ? client
            .find({
              collection: 'venues',
              where: { id: { equals: venueId } },
              select: { name: true, address: true, mapUrl: true },
              depth: 0,
              limit: 1,
              overrideAccess: true,
            })
            .then((res) => res.docs.at(0) ?? null)
        : Promise.resolve(null),
      allPlayerIds.length > 0
        ? client.find({
            collection: 'players',
            where: { id: { in: allPlayerIds } },
            select: { name: true, shirtNumber: true },
            depth: 0,
            pagination: false,
            overrideAccess: true,
          })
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
        }
      : null;

  const appearances: PublicMatchAppearance[] = appearanceIds.flatMap((id) => {
    const player = playersById.get(String(id));
    return player ? [player] : [];
  });

  const events: PublicMatchEvent[] = rawEvents.map((eventRecord, index) => {
    const eventType =
      eventRecord.eventType === 'yellow-card' ||
      eventRecord.eventType === 'red-card'
        ? eventRecord.eventType
        : 'goal';
    const ownGoal =
      eventRecord.ownGoal === 'goldgetters' ||
      eventRecord.ownGoal === 'opponent'
        ? eventRecord.ownGoal
        : 'none';
    const playerId = extractRelationId(eventRecord.player);
    const assistPlayerId = extractRelationId(eventRecord.assistPlayer);

    return {
      id: toNonEmptyStringOrNull(eventRecord.id) ?? `event-${index}`,
      eventType,
      ownGoal,
      minute: toFiniteNumberOrNull(eventRecord.minute),
      playerName:
        playerId !== null
          ? (playersById.get(String(playerId))?.name ?? null)
          : null,
      assistPlayerName:
        assistPlayerId !== null
          ? (playersById.get(String(assistPlayerId))?.name ?? null)
          : null,
      notes: toNonEmptyStringOrNull(eventRecord.notes),
    };
  });

  return {
    id: doc.id,
    title,
    date,
    status: normalizeMatchStatus(doc.status),
    homeTeamName: lookupName(teamsById, doc.homeTeam),
    awayTeamName: lookupName(teamsById, doc.awayTeam),
    homeScore: toFiniteNumberOrNull(doc.homeScore),
    awayScore: toFiniteNumberOrNull(doc.awayScore),
    seasonName: lookupName(seasonsById, doc.season),
    leagueName: lookupName(leaguesById, doc.league),
    venueName,
    venue,
    appearances,
    events,
  };
}
