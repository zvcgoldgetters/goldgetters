import type { Access } from 'payload';
import { isEditorial } from './roles';

const publicImageSizes = ['w480', 'w960', 'w1600'] as const;

function requestedFilename(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null || !('filename' in data)) {
    return undefined;
  }
  return typeof data.filename === 'string' ? data.filename : undefined;
}

function propertyValue(data: unknown, property: string): unknown {
  if (typeof data !== 'object' || data === null || !(property in data)) {
    return undefined;
  }
  return (data as Record<string, unknown>)[property];
}

function collectionHasField(
  payload: unknown,
  collectionSlug: string,
  fieldName: string,
): boolean {
  const collections = propertyValue(payload, 'collections');
  const collection = propertyValue(collections, collectionSlug);
  const config = propertyValue(collection, 'config');

  function containsField(fields: unknown): boolean {
    return (
      Array.isArray(fields) &&
      fields.some((field) => {
        if (propertyValue(field, 'name') === fieldName) {
          return true;
        }
        return containsField(propertyValue(field, 'fields'));
      })
    );
  }

  return containsField(propertyValue(config, 'fields'));
}

/**
 * Public media delivery is limited to generated responsive variants that are
 * referenced by published News/Albums, an active/reserve player, any public
 * team, or a venue used by a match. Originals, unreferenced files, and
 * non-image uploads remain editorial-only.
 */
export const readPublishedMedia: Access = async ({
  data,
  isReadingStaticFile,
  req,
}) => {
  if (await isEditorial({ req })) {
    return true;
  }

  if (!isReadingStaticFile) {
    return false;
  }

  const filename = requestedFilename(data);
  if (!filename) {
    return false;
  }

  const variantMatches = publicImageSizes.map((size) => ({
    [`sizes.${size}.filename`]: { equals: filename },
  }));
  const mediaResult = await req.payload.find({
    collection: 'media',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    pagination: false,
    select: { id: true, mimeType: true },
    where: { or: variantMatches },
  });
  if (mediaResult.docs.length === 0) {
    return false;
  }
  const media: unknown = mediaResult.docs[0];
  const mediaId = propertyValue(media, 'id');
  if (typeof mediaId !== 'number' && typeof mediaId !== 'string') {
    return false;
  }

  const mimeType = propertyValue(media, 'mimeType');
  if (
    typeof mimeType !== 'string' ||
    !mimeType.toLowerCase().startsWith('image/')
  ) {
    return false;
  }

  const playersHavePhotos = collectionHasField(req.payload, 'players', 'photo');
  const teamImageFields = ['image', 'logo', 'kitImage'].filter((field) =>
    collectionHasField(req.payload, 'teams', field),
  );
  const leaguesHaveLogos = collectionHasField(req.payload, 'leagues', 'logo');
  const [
    publishedNews,
    publishedAlbums,
    squadPlayers,
    matchingTeams,
    matchingLeagues,
    matchingVenues,
  ] = await Promise.all([
    req.payload.find({
      collection: 'news',
      depth: 0,
      draft: false,
      limit: 1,
      overrideAccess: true,
      pagination: false,
      select: { title: true },
      where: {
        and: [
          { _status: { equals: 'published' } },
          { image: { equals: mediaId } },
        ],
      },
    }),
    req.payload.find({
      collection: 'albums',
      depth: 0,
      draft: false,
      limit: 1,
      overrideAccess: true,
      pagination: false,
      select: { title: true },
      where: {
        and: [
          { _status: { equals: 'published' } },
          { photos: { contains: mediaId } },
        ],
      },
    }),
    playersHavePhotos
      ? req.payload.find({
          collection: 'players',
          depth: 0,
          limit: 1,
          overrideAccess: true,
          pagination: false,
          select: { name: true },
          where: {
            and: [
              { status: { in: ['active', 'reserve'] } },
              { photo: { equals: mediaId } },
            ],
          },
        })
      : Promise.resolve({ docs: [] }),
    teamImageFields.length > 0
      ? req.payload.find({
          collection: 'teams',
          depth: 0,
          limit: 1,
          overrideAccess: true,
          pagination: false,
          select: { name: true },
          where: {
            or: teamImageFields.map((field) => ({
              [field]: { equals: mediaId },
            })),
          },
        })
      : Promise.resolve({ docs: [] }),
    leaguesHaveLogos
      ? req.payload.find({
          collection: 'leagues',
          depth: 0,
          limit: 1,
          overrideAccess: true,
          pagination: false,
          select: { name: true },
          where: { logo: { equals: mediaId } },
        })
      : Promise.resolve({ docs: [] }),
    req.payload.find({
      collection: 'venues',
      depth: 0,
      limit: 100,
      overrideAccess: true,
      pagination: false,
      select: { name: true },
      where: { image: { equals: mediaId } },
    }),
  ]);

  const venueIds = matchingVenues.docs.map((venue) => venue.id);
  const matchesUsingVenues =
    venueIds.length > 0
      ? await req.payload.find({
          collection: 'matches',
          depth: 0,
          limit: 1,
          overrideAccess: true,
          pagination: false,
          select: { title: true },
          where: { venue: { in: venueIds } },
        })
      : { docs: [] };
  if (
    publishedNews.docs.length === 0 &&
    publishedAlbums.docs.length === 0 &&
    squadPlayers.docs.length === 0 &&
    matchingTeams.docs.length === 0 &&
    matchingLeagues.docs.length === 0 &&
    matchesUsingVenues.docs.length === 0
  ) {
    return false;
  }

  // Payload uses this constraint to resolve the exact document for its S3
  // adapter, which then streams bytes through the app-controlled file route.
  return { id: { equals: mediaId } };
};
