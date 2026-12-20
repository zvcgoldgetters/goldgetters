import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import { withTransientRetry } from '@/lib/retry';
import { TEAM_CACHE_TAG } from '@/payload/collections/revalidation';

export type PublicPlayerStatus = 'active' | 'reserve';
export type PublicPlayerPosition = 'goalkeeper' | 'outfield';
export type PublicClubRole =
  'captain' | 'chairman' | 'secretary' | 'webmaster' | 'player';
export type PublicLicenseStatus = 'player' | 'none';

export type PublicMediaImage = {
  src: string;
  alt: string;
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

const PREFERRED_IMAGE_SIZES = ['w960', 'w480', 'w1600'] as const;
const MAX_INITIALS_PARTS = 2;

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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'ZV';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, MAX_INITIALS_PARTS).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function normalizeImage(
  value: unknown,
  altFallback: string,
  useContextualAlt = false,
): PublicMediaImage | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const media = value as Record<string, unknown>;
  if (
    typeof media.mimeType !== 'string' ||
    !media.mimeType.toLowerCase().startsWith('image/') ||
    typeof media.sizes !== 'object' ||
    media.sizes === null
  ) {
    return null;
  }

  const sizes = media.sizes as Record<string, unknown>;
  const variant = PREFERRED_IMAGE_SIZES.map((size) => sizes[size]).find(
    (candidate) => {
      if (typeof candidate !== 'object' || candidate === null) {
        return false;
      }
      const candidateFilename = (candidate as Record<string, unknown>).filename;
      return (
        typeof candidateFilename === 'string' && candidateFilename.length > 0
      );
    },
  );
  if (typeof variant !== 'object' || variant === null) {
    return null;
  }

  const filename = (variant as Record<string, unknown>).filename;
  if (typeof filename !== 'string' || filename.length === 0) {
    return null;
  }

  const alt = typeof media.alt === 'string' ? media.alt.trim() : '';
  return {
    src: `/api/media/file/${encodeURIComponent(filename)}`,
    alt: useContextualAlt ? altFallback : alt || altFallback,
  };
}

function normalizePosition(value: unknown): PublicPlayerPosition | null {
  return value === 'goalkeeper' || value === 'outfield' ? value : null;
}

function normalizeClubRole(value: unknown): PublicClubRole | null {
  return value === 'captain' ||
    value === 'chairman' ||
    value === 'secretary' ||
    value === 'webmaster' ||
    value === 'player'
    ? value
    : null;
}

function normalizeLicenseStatus(value: unknown): PublicLicenseStatus | null {
  return value === 'player' || value === 'none' ? value : null;
}

function parseIsoYear(value: unknown): number | null {
  if (typeof value !== 'string' && !(value instanceof Date)) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.getUTCFullYear();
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
        .map((doc) => extractRelationId(doc.team))
        .filter((id): id is string | number => id !== null),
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
      const teamId = extractRelationId(doc.team);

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
          photo: normalizeImage(doc.photo, name, true),
          position: normalizePosition(doc.position),
          clubRole: normalizeClubRole(doc.clubRole),
          licenseStatus: normalizeLicenseStatus(doc.licenseStatus),
          joinedYear: parseIsoYear(doc.joinedAt),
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
          image: normalizeImage(primaryTeam.image, primaryTeamName),
          logo: normalizeImage(primaryTeam.logo, `${primaryTeamName} schild`),
          kitImage: normalizeImage(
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
