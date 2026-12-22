import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import type { Player } from '@/payload-types';
import { getUtcYear } from '@/lib/date-formatting';
import { normalizePublicImage } from '@/lib/media-formatting';
import { getRelationId } from '@/lib/payload-relations';
import { getInitials } from '@/lib/text-formatting';
import { withTransientRetry } from '@/lib/retry';
import { TEAM_CACHE_TAG } from '@/payload/collections/revalidation';

export type PublicPlayerStatus = Extract<
  Player['status'],
  'active' | 'reserve'
>;
export type PublicPlayerPosition = NonNullable<Player['position']>;
export type PublicClubRole = NonNullable<Player['clubRole']>;
export type PublicLicenseStatus = NonNullable<Player['licenseStatus']>;

export type PublicMediaImage = {
  src: string;
  alt: string;
  focalX?: number | null;
  focalY?: number | null;
};

export type PublicTeamPlayer = {
  id: string | number;
  name: string;
  initials: string;
  status: PublicPlayerStatus;
  shirtNumber: number | null;
  teamName: string | null;
  photo: PublicMediaImage | null;
  position: PublicPlayerPosition | null;
  clubRole: PublicClubRole | null;
  licenseStatus: PublicLicenseStatus | null;
  joinedYear: number | null;
  joinedAt?: string | null;
};

export type TeamHeroData = {
  teamName: string;
  leagueName: string | null;
  image: PublicMediaImage | null;
  logo: PublicMediaImage | null;
  kitImage: PublicMediaImage | null;
  coreCount: number;
  reserveCount: number;
};

export type TeamRosterData = {
  hero?: TeamHeroData | null;
  corePlayers: PublicTeamPlayer[];
  reservePlayers: PublicTeamPlayer[];
};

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

async function findPublicTeamRosterDirect(
  payload?: Pick<Payload, 'find'>,
): Promise<TeamRosterData> {
  const client =
    payload ??
    (await getPayload({ config: (await import('@/payload.config')).default }));

  const playersResult = await withTransientRetry(() =>
    client.find({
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
        photo: true,
        position: true,
        clubRole: true,
        licenseStatus: true,
        joinedAt: true,
      },
      depth: 1,
      pagination: false,
      sort: 'name',
      overrideAccess: true,
    }),
  );

  const teamIds = Array.from(
    new Set(
      playersResult.docs
        .map((doc) => getRelationId(doc.team))
        .filter((id): id is number => id !== null),
    ),
  );

  const teamDocs =
    teamIds.length > 0
      ? (
          await withTransientRetry(() =>
            client.find({
              collection: 'teams',
              where: {
                id: {
                  in: teamIds,
                },
              },
              select: {
                name: true,
                league: true,
                image: true,
                logo: true,
                kitImage: true,
              },
              depth: 1,
              pagination: false,
              overrideAccess: true,
            }),
          )
        ).docs
      : [];

  const teamNamesById: Record<string, string> = Object.fromEntries(
    teamDocs.flatMap((team) =>
      typeof team.name === 'string' && team.name.trim().length > 0
        ? [[String(team.id), team.name.trim()] as const]
        : [],
    ),
  );

  const publicPlayers: PublicTeamPlayer[] = playersResult.docs.flatMap(
    (doc) => {
      if (
        (doc.status !== 'active' && doc.status !== 'reserve') ||
        typeof doc.name !== 'string'
      ) {
        return [];
      }

      const name = doc.name.trim();
      const teamId = getRelationId(doc.team);

      return [
        {
          id: doc.id,
          name,
          initials: getInitials(name),
          status: doc.status,
          shirtNumber:
            typeof doc.shirtNumber === 'number' &&
            Number.isFinite(doc.shirtNumber)
              ? doc.shirtNumber
              : null,
          teamName:
            teamId !== null ? (teamNamesById[String(teamId)] ?? null) : null,
          photo: normalizePublicImage(doc.photo, name),
          position: doc.position ?? null,
          clubRole: doc.clubRole ?? null,
          licenseStatus: doc.licenseStatus ?? null,
          joinedYear: getUtcYear(doc.joinedAt),
          joinedAt: typeof doc.joinedAt === 'string' ? doc.joinedAt : null,
        },
      ];
    },
  );

  const corePlayers = publicPlayers
    .filter((player) => player.status === 'active')
    .toSorted(comparePlayers);
  const reservePlayers = publicPlayers
    .filter((player) => player.status === 'reserve')
    .toSorted(comparePlayers);

  const primaryTeam = teamDocs[0];
  const primaryTeamName =
    primaryTeam && typeof primaryTeam.name === 'string'
      ? primaryTeam.name.trim()
      : null;
  const primaryLeague =
    primaryTeam &&
    typeof primaryTeam.league === 'object' &&
    primaryTeam.league !== null &&
    'name' in primaryTeam.league &&
    typeof primaryTeam.league.name === 'string'
      ? primaryTeam.league.name.trim()
      : null;

  const hero: TeamHeroData | null =
    primaryTeam && primaryTeamName
      ? {
          teamName: primaryTeamName,
          leagueName: primaryLeague,
          image: normalizePublicImage(primaryTeam.image, primaryTeamName),
          logo: normalizePublicImage(
            primaryTeam.logo,
            `${primaryTeamName} schild`,
          ),
          kitImage: normalizePublicImage(
            primaryTeam.kitImage,
            `${primaryTeamName} uitrusting`,
          ),
          coreCount: corePlayers.length,
          reserveCount: reservePlayers.length,
        }
      : null;

  return {
    hero,
    corePlayers,
    reservePlayers,
  };
}

const getCachedPublicTeamRoster = unstable_cache(
  async (): Promise<TeamRosterData> => findPublicTeamRosterDirect(),
  ['public-team-roster'],
  {
    tags: [TEAM_CACHE_TAG],
    revalidate: 3600,
  },
);

export async function findPublicTeamRoster(
  payload?: Pick<Payload, 'find'>,
): Promise<TeamRosterData> {
  return payload !== undefined
    ? findPublicTeamRosterDirect(payload)
    : getCachedPublicTeamRoster();
}
