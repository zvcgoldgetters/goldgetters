import config from '@/payload.config';
import { getPayload, type Payload } from 'payload';

export type PublicPlayerStatus = 'active' | 'reserve';

export type PublicTeamPlayer = {
  id: string | number;
  name: string;
  status: PublicPlayerStatus;
  shirtNumber: number | null;
  teamName: string | null;
};

export type TeamRosterData = {
  corePlayers: PublicTeamPlayer[];
  reservePlayers: PublicTeamPlayer[];
};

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

function comparePlayers(
  first: PublicTeamPlayer,
  second: PublicTeamPlayer,
): number {
  if (first.shirtNumber !== null && second.shirtNumber !== null) {
    if (first.shirtNumber !== second.shirtNumber) {
      return first.shirtNumber - second.shirtNumber;
    }
  } else if (first.shirtNumber !== null) {
    return -1;
  } else if (second.shirtNumber !== null) {
    return 1;
  }

  return first.name.localeCompare(second.name, 'nl-BE');
}

export async function findPublicTeamRoster(
  payload?: Payload,
): Promise<TeamRosterData> {
  const client = payload ?? (await getPayload({ config }));

  const playersResult = await client.find({
    collection: 'players',
    where: {
      status: {
        in: ['active', 'reserve'],
      },
    },
    select: {
      name: true,
      status: true,
      shirtNumber: true,
      team: true,
    },
    depth: 0,
    pagination: false,
    sort: 'name',
    overrideAccess: true,
  });

  const teamIds = Array.from(
    new Set(
      playersResult.docs
        .map((doc) => extractRelationId(doc.team))
        .filter((id): id is string | number => id !== null),
    ),
  );

  const teamNamesById: Record<string, string> =
    teamIds.length > 0
      ? Object.fromEntries(
          (
            await client.find({
              collection: 'teams',
              where: {
                id: {
                  in: teamIds,
                },
              },
              select: {
                name: true,
              },
              depth: 0,
              pagination: false,
              overrideAccess: true,
            })
          ).docs.flatMap((team) =>
            typeof team.name === 'string' && team.name.trim().length > 0
              ? [[String(team.id), team.name.trim()] as const]
              : [],
          ),
        )
      : {};

  const publicPlayers: PublicTeamPlayer[] = playersResult.docs.flatMap(
    (doc) => {
      if (
        (doc.status !== 'active' && doc.status !== 'reserve') ||
        typeof doc.name !== 'string'
      ) {
        return [];
      }

      const teamId = extractRelationId(doc.team);
      return [
        {
          id: doc.id,
          name: doc.name,
          status: doc.status,
          shirtNumber:
            typeof doc.shirtNumber === 'number' &&
            Number.isFinite(doc.shirtNumber)
              ? doc.shirtNumber
              : null,
          teamName:
            teamId !== null ? (teamNamesById[String(teamId)] ?? null) : null,
        },
      ];
    },
  );

  return {
    corePlayers: publicPlayers
      .filter((player) => player.status === 'active')
      .toSorted(comparePlayers),
    reservePlayers: publicPlayers
      .filter((player) => player.status === 'reserve')
      .toSorted(comparePlayers),
  };
}
