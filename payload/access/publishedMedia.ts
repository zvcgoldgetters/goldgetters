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

/**
 * Public media delivery is limited to generated responsive variants that are
 * referenced by a published News or Albums record, an active/reserve Player
 * portrait, or a public Team image/logo/kit asset. Originals, unreferenced
 * files, and non-image uploads remain editorial-only.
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

  const [publishedNews, publishedAlbums, squadPlayers, publicTeams] =
    await Promise.all([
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
      req.payload.find({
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
      }),
      req.payload.find({
        collection: 'teams',
        depth: 0,
        limit: 1,
        overrideAccess: true,
        pagination: false,
        select: { name: true },
        where: {
          or: [
            { image: { equals: mediaId } },
            { logo: { equals: mediaId } },
            { kitImage: { equals: mediaId } },
          ],
        },
      }),
    ]);

  if (
    publishedNews.docs.length === 0 &&
    publishedAlbums.docs.length === 0 &&
    squadPlayers.docs.length === 0 &&
    publicTeams.docs.length === 0
  ) {
    return false;
  }

  // Payload uses this constraint to resolve the exact document for its S3
  // adapter, which then streams bytes through the app-controlled file route.
  return { id: { equals: mediaId } };
};
