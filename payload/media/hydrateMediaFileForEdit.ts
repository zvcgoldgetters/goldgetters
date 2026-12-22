import { APIError, type CollectionBeforeOperationHook } from 'payload';
import { isEditorial } from '../access/roles';

const STORAGE_READ_ERROR_STATUS = 502;

function hasUploadEdits(query: unknown): boolean {
  if (
    typeof query !== 'object' ||
    query === null ||
    !('uploadEdits' in query)
  ) {
    return false;
  }
  const value = (query as Record<string, unknown>).uploadEdits;
  return typeof value === 'object' && value !== null;
}

/**
 * When editing focalPoint/crop on a media doc without re-uploading a file,
 * Payload normally re-fetches the original via HTTP without the user's cookie.
 * Because originals are editorial-only, reuse the configured storage handler
 * on authorized editorial updates so originals stay private.
 */
export const hydrateMediaFileForEdit: CollectionBeforeOperationHook<
  'media'
  // eslint-disable-next-line @typescript-eslint/no-deprecated
> = async ({ args, operation, req }) => {
  if (operation !== 'update' || req.file || !hasUploadEdits(req.query)) {
    return args;
  }

  const id = 'id' in args ? args.id : undefined;
  if (typeof id !== 'string' && typeof id !== 'number') {
    return args;
  }

  if (!(await isEditorial({ req }))) {
    return args;
  }

  const handlers = req.payload.collections.media?.config.upload.handlers;
  const staticHandler = Array.isArray(handlers) ? handlers[0] : undefined;
  if (typeof staticHandler !== 'function') {
    return args;
  }

  const doc = await req.payload.findByID({
    collection: 'media',
    id,
    depth: 0,
    overrideAccess: false,
    req,
  });

  const filename =
    typeof doc.filename === 'string' && doc.filename ? doc.filename : undefined;
  if (!filename) {
    return args;
  }

  const response = await staticHandler(req, {
    doc,
    params: { collection: 'media', filename },
  });
  if (!response?.ok) {
    throw new APIError(
      'Could not load the original media file from storage for editing.',
      STORAGE_READ_ERROR_STATUS,
    );
  }

  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength) {
    throw new APIError(
      'Could not load the original media file from storage for editing.',
      STORAGE_READ_ERROR_STATUS,
    );
  }

  const buffer = Buffer.from(bytes);
  const mimetype =
    (typeof doc.mimeType === 'string' && doc.mimeType
      ? doc.mimeType
      : response.headers.get('content-type')) ?? 'application/octet-stream';

  // eslint-disable-next-line functional/immutable-data
  Object.assign(req, {
    file: {
      data: buffer,
      mimetype,
      name: filename,
      size: buffer.byteLength,
    },
  });

  return args;
};
