export type AssistEventInput = {
  eventType: 'goal' | 'yellow-card' | 'red-card';
  ownGoal?: 'none' | 'goldgetters' | 'opponent' | null;
  playerId?: string | number | null;
  assistPlayerId?: string | number | null;
};

export type AssistPairCount = {
  passerId: string;
  scorerId: string;
  count: number;
};

export type PlayerAssistPartner = {
  partnerId: string;
  partnerName: string;
  /** Goals scored by this player assisted by the partner ("Assist van"). */
  assistedBy: number;
  /** Goals scored by the partner assisted by this player ("Assist aan"). */
  assistsGiven: number;
  total: number;
};

function toCleanId(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const normalized = String(value).trim();
  return normalized.length > 0 ? normalized : null;
}

/**
 * Aggregates directed assist pairs and unassisted goals (scorer -> scorer)
 * from match events. Diagonal pairs let the club-wide matrix show goals that
 * had no credited assister without treating them as a player partnership.
 * Reusable for both single-player views (#287) and club-wide assist views (#292).
 */
export function aggregateAssistPairs(
  events: readonly AssistEventInput[],
): AssistPairCount[] {
  const counts = events.reduce<Record<string, AssistPairCount | undefined>>(
    (acc, event) => {
      if (event.eventType !== 'goal' || event.ownGoal === 'goldgetters') {
        return acc;
      }

      const passerId = toCleanId(event.assistPlayerId);
      const scorerId = toCleanId(event.playerId);
      if (scorerId === null) {
        return acc;
      }

      const sourceId = passerId ?? scorerId;
      if (sourceId === scorerId && passerId !== null) {
        return acc;
      }

      const key = `${sourceId}\u0000${scorerId}`;
      const existing = acc[key];
      return {
        ...acc,
        [key]: existing
          ? { ...existing, count: existing.count + 1 }
          : { passerId: sourceId, scorerId, count: 1 },
      };
    },
    {},
  );

  return Object.values(counts)
    .flatMap((pair) => (pair ? [pair] : []))
    .toSorted(
      (first, second) =>
        second.count - first.count ||
        first.passerId.localeCompare(second.passerId) ||
        first.scorerId.localeCompare(second.scorerId),
    );
}

/**
 * Derives combined "Assist van" / "Assist aan" partner rows for a single player
 * from pre-aggregated assist pairs. Diagonal rows represent unassisted goals
 * and are deliberately excluded from partner totals.
 */
export function getPlayerAssistPartners(
  pairs: readonly AssistPairCount[],
  playerId: string | number,
  playerNameById: ReadonlyMap<string, string>,
): PlayerAssistPartner[] {
  const targetId = toCleanId(playerId);
  if (targetId === null) {
    return [];
  }

  const byPartner = pairs.reduce<Record<string, PlayerAssistPartner>>(
    (acc, pair) => {
      const isAssistedBy =
        pair.scorerId === targetId && pair.passerId !== targetId;
      const isAssistGiven =
        pair.passerId === targetId && pair.scorerId !== targetId;

      if (!isAssistedBy && !isAssistGiven) {
        return acc;
      }

      const partnerId = isAssistedBy ? pair.passerId : pair.scorerId;
      const partnerName = playerNameById.get(partnerId);
      if (!partnerName) {
        return acc;
      }

      const existing = acc[partnerId] ?? {
        partnerId,
        partnerName,
        assistedBy: 0,
        assistsGiven: 0,
        total: 0,
      };

      const updated: PlayerAssistPartner = {
        ...existing,
        assistedBy: existing.assistedBy + (isAssistedBy ? pair.count : 0),
        assistsGiven: existing.assistsGiven + (isAssistGiven ? pair.count : 0),
        total: existing.total + pair.count,
      };

      return { ...acc, [partnerId]: updated };
    },
    {},
  );

  return Object.values(byPartner).toSorted(
    (first, second) =>
      second.total - first.total ||
      first.partnerName.localeCompare(second.partnerName, 'nl-BE'),
  );
}
