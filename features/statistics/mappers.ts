import {
  classifyLeagueType,
  isGoldgettersTeam,
  type EnrichedMatchRecord,
  type MatchCategory,
  type MatchEventRecordInput,
  type MinuteGoalKind,
  type PublicSeasonOption,
} from '@/lib/statistics';

const ISO_DATE_LENGTH = 10;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function toNonEmptyStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toFiniteNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toIsoDateStringOrNull(value: unknown): string | null {
  const trimmed = toNonEmptyStringOrNull(value);
  if (trimmed === null) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, ISO_DATE_LENGTH);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString().slice(0, ISO_DATE_LENGTH);
}

export function extractRelationId(value: unknown): string | number | null {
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

function toMinuteGoalKind(
  ownGoal: unknown,
  playerId: string | number | null,
): MinuteGoalKind {
  if (ownGoal === 'goldgetters') {
    return 'concededOwnGoal';
  }
  if (ownGoal === 'opponent') {
    return 'scoredOwnGoal';
  }
  return playerId !== null ? 'scoredRegular' : 'concededRegular';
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

export function mapSeasonOptions(
  docs: readonly { id: string | number; name?: unknown }[],
): PublicSeasonOption[] {
  return docs.flatMap((doc) => {
    const name = toNonEmptyStringOrNull(doc.name);
    return name !== null ? [{ id: doc.id, name }] : [];
  });
}

export function mapLeagueMetaById(
  docs: readonly { id: string | number; name?: unknown; type?: unknown }[],
): Map<string, { name: string | null; category: MatchCategory }> {
  return new Map(
    docs.map((doc) => [
      String(doc.id),
      {
        name: toNonEmptyStringOrNull(doc.name),
        category: classifyLeagueType(toNonEmptyStringOrNull(doc.type)),
      },
    ]),
  );
}

export function mapGoldgettersTeamIds(
  docs: readonly { id: string | number; name?: unknown; slug?: unknown }[],
): Set<string> {
  return new Set(
    docs.flatMap((doc) =>
      isGoldgettersTeam(
        toNonEmptyStringOrNull(doc.name),
        toNonEmptyStringOrNull(doc.slug),
      )
        ? [String(doc.id)]
        : [],
    ),
  );
}

export function mapEnrichedMatches(
  docs: readonly Record<string, unknown>[],
  leagueById: ReadonlyMap<
    string,
    { name: string | null; category: MatchCategory }
  >,
): EnrichedMatchRecord[] {
  return docs.map((doc) => {
    const leagueId = extractRelationId(doc.league);
    const leagueMeta =
      leagueId !== null ? leagueById.get(String(leagueId)) : undefined;
    const rawEvents = Array.isArray(doc.events)
      ? doc.events.filter(isRecord)
      : [];
    const minuteGoals = rawEvents.flatMap((event) => {
      const eventType =
        event.eventType === 'yellow-card' || event.eventType === 'red-card'
          ? event.eventType
          : 'goal';
      const minute = toFiniteNumberOrNull(event.minute);
      if (eventType !== 'goal' || minute === null || minute < 0) {
        return [];
      }
      return [
        {
          minute,
          kind: toMinuteGoalKind(
            event.ownGoal,
            extractRelationId(event.player),
          ),
        },
      ];
    });

    const homeTeamId = extractRelationId(doc.homeTeam);
    const awayTeamId = extractRelationId(doc.awayTeam);
    const venueId = extractRelationId(doc.venue);

    return {
      id: extractRelationId(doc.id),
      season: extractRelationId(doc.season),
      league: leagueId,
      appearances: Array.isArray(doc.appearances)
        ? doc.appearances.map(extractRelationId)
        : [],
      events: rawEvents.map(toMatchEventInput),
      leagueId: leagueId !== null ? String(leagueId) : null,
      venueId: venueId !== null ? String(venueId) : null,
      date: toIsoDateStringOrNull(doc.date),
      category: leagueMeta?.category ?? 'competition',
      homeTeamId: homeTeamId !== null ? String(homeTeamId) : null,
      awayTeamId: awayTeamId !== null ? String(awayTeamId) : null,
      homeScore: toFiniteNumberOrNull(doc.homeScore),
      awayScore: toFiniteNumberOrNull(doc.awayScore),
      minuteGoals,
    };
  });
}

export function mapVenueMetaById(
  docs: readonly { id: string | number; name?: unknown }[],
): Map<string, { id: string | number; name: string }> {
  return new Map(
    docs.flatMap((doc) => {
      const name = toNonEmptyStringOrNull(doc.name);
      return name !== null
        ? [[String(doc.id), { id: doc.id, name }] as const]
        : [];
    }),
  );
}

export function mapPlayerMetaById(
  docs: readonly {
    id: string | number;
    name?: unknown;
    shirtNumber?: unknown;
  }[],
): Map<string, { name: string; shirtNumber: number | null }> {
  return new Map(
    docs.flatMap((doc) => {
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
}
