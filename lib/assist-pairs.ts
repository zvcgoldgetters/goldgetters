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

export type AssistPairPhoto = {
  src: string;
  alt: string;
};

export type NamedAssistPair = {
  passerId: string;
  passerName: string;
  passerPhoto?: AssistPairPhoto | null;
  scorerId: string;
  scorerName: string;
  scorerPhoto?: AssistPairPhoto | null;
  count: number;
};

export type ReciprocalDuo = {
  key: string;
  firstId: string;
  firstName: string;
  firstPhoto: AssistPairPhoto | null;
  secondId: string;
  secondName: string;
  secondPhoto: AssistPairPhoto | null;
  firstToSecond: number;
  secondToFirst: number;
  total: number;
};

export type RankedReciprocalDuo = ReciprocalDuo & {
  rank: number;
  isTied: boolean;
  sharePercent: number;
};

export type AssistMatrixPlayer = {
  name: string;
  photo: AssistPairPhoto | null;
};

export type AssistMatrixModel = {
  sortedPlayers: (readonly [string, AssistMatrixPlayer])[];
  counts: Map<string, number>;
  maxCount: number;
};

const EMPTY_MAX_VALUE = 1;
const PERCENT_SCALE = 100;

export function getShortDisplayName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || name;
}

export function getSplitPercentages(
  firstCount: number,
  secondCount: number,
): { firstPercent: number; secondPercent: number } {
  const total = firstCount + secondCount;
  if (total <= 0) {
    return { firstPercent: 0, secondPercent: 0 };
  }
  const firstPercent = Math.round((firstCount / total) * PERCENT_SCALE);
  return { firstPercent, secondPercent: PERCENT_SCALE - firstPercent };
}

export function getMatrixHeatIntensity(
  count: number,
  maxCount: number,
  levelCount: number,
): number {
  if (count <= 0 || maxCount <= 0 || levelCount <= 1) {
    return 0;
  }
  const maxIndex = levelCount - 1;
  return Math.min(Math.ceil((count / maxCount) * maxIndex), maxIndex);
}

/**
 * Aggregates reciprocal assist duos (both directions summed once), excluding
 * diagonal unassisted goals, and computes competition ranks, ties, and share.
 */
export function buildReciprocalDuos(
  pairs: readonly NamedAssistPair[],
): RankedReciprocalDuo[] {
  const assistedPairs = pairs.filter((pair) => pair.passerId !== pair.scorerId);
  const totalAssistedGoals = assistedPairs.reduce(
    (sum, pair) => sum + pair.count,
    0,
  );
  const duos = assistedPairs.reduce<Record<string, ReciprocalDuo>>(
    (currentDuos, pair) => {
      const [firstId, secondId] = [pair.passerId, pair.scorerId].toSorted();
      const key = `${firstId}::${secondId}`;
      const firstIsPasser = pair.passerId === firstId;
      const current = currentDuos[key] ?? {
        key,
        firstId,
        firstName: firstIsPasser ? pair.passerName : pair.scorerName,
        firstPhoto: firstIsPasser
          ? (pair.passerPhoto ?? null)
          : (pair.scorerPhoto ?? null),
        secondId,
        secondName: firstIsPasser ? pair.scorerName : pair.passerName,
        secondPhoto: firstIsPasser
          ? (pair.scorerPhoto ?? null)
          : (pair.passerPhoto ?? null),
        firstToSecond: 0,
        secondToFirst: 0,
        total: 0,
      };
      const firstToSecond =
        current.firstToSecond + (firstIsPasser ? pair.count : 0);
      const secondToFirst =
        current.secondToFirst + (firstIsPasser ? 0 : pair.count);
      return {
        ...currentDuos,
        [key]: {
          ...current,
          firstToSecond,
          secondToFirst,
          total: firstToSecond + secondToFirst,
        },
      };
    },
    {},
  );

  const sorted = Object.values(duos).toSorted(
    (first, second) =>
      second.total - first.total ||
      first.firstName.localeCompare(second.firstName, 'nl-BE') ||
      first.secondName.localeCompare(second.secondName, 'nl-BE'),
  );

  const countByTotal = sorted.reduce<Record<number, number>>(
    (acc, duo) => ({ ...acc, [duo.total]: (acc[duo.total] ?? 0) + 1 }),
    {},
  );

  return sorted.map((duo) => {
    const rank = sorted.findIndex((entry) => entry.total === duo.total) + 1;
    const sharePercent =
      totalAssistedGoals > 0
        ? Math.round((duo.total / totalAssistedGoals) * PERCENT_SCALE)
        : 0;
    return {
      ...duo,
      rank,
      isTied: (countByTotal[duo.total] ?? 0) > 1,
      sharePercent,
    };
  });
}

/**
 * Prepares sorted player axes, directional count lookup, and max cell value
 * for rendering the assist adjacency matrix.
 */
export function buildAssistMatrixModel(
  pairs: readonly NamedAssistPair[],
  players: readonly { id: string; name: string }[],
): AssistMatrixModel {
  const playerEntries = [
    ...players.map(
      (player) => [player.id, { name: player.name, photo: null }] as const,
    ),
    ...pairs.flatMap((pair) => [
      [
        pair.passerId,
        { name: pair.passerName, photo: pair.passerPhoto ?? null },
      ] as const,
      [
        pair.scorerId,
        { name: pair.scorerName, photo: pair.scorerPhoto ?? null },
      ] as const,
    ]),
  ];
  const playersById = playerEntries.reduce<
    Record<string, AssistMatrixPlayer | undefined>
  >(
    (current, [id, player]) => ({
      ...current,
      [id]: {
        name: player.name,
        photo: player.photo ?? current[id]?.photo ?? null,
      },
    }),
    {},
  );
  const sortedPlayers = Object.entries(playersById)
    .flatMap(([id, player]) => (player ? [[id, player] as const] : []))
    .toSorted(([, first], [, second]) =>
      first.name.localeCompare(second.name, 'nl-BE'),
    );
  const counts = new Map(
    pairs.map((pair) => [`${pair.passerId}->${pair.scorerId}`, pair.count]),
  );
  const maxCount = Math.max(
    ...pairs.map((pair) => pair.count),
    EMPTY_MAX_VALUE,
  );

  return { sortedPlayers, counts, maxCount };
}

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
