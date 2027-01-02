import { APIError, type CollectionBeforeOperationHook } from 'payload';
import { fileTypeFromBuffer } from 'file-type/core';
import { jsquashSharp } from './jsquashSharp';

/** Use the shared in-memory decoder to validate images before Payload's size-generation path. */
export const validateMediaImageUpload: CollectionBeforeOperationHook<
  'media'
> = async ({ req }) => {
  const file = req.file;
  if (!file?.mimetype.startsWith('image/')) {
    return;
  }

  try {
    const data = await (async () => {
      if (file.data.byteLength) {
        return file.data;
      }
      if (file.tempFilePath) {
        return (await import('node:fs/promises')).readFile(file.tempFilePath);
      }
      return undefined;
    })();
    if (!data || !data.byteLength) {
      throw new Error('Image file has no readable bytes');
    }
    if (!file.data.byteLength) {
      // Payload's following native size-generation hook reads this request file.
      // eslint-disable-next-line functional/immutable-data
      req.file = { ...file, data, tempFilePath: undefined };
    }
    const detected = await fileTypeFromBuffer(data);
    if (!detected || detected.mime !== file.mimetype) {
      throw new Error('Image signature does not match declared MIME type');
    }
    await jsquashSharp(data).stats();
  } catch {
    throw new APIError(
      'Het afbeeldingsbestand is onvolledig, ongeldig of niet ondersteund.',
      400,
    );
  }
};
