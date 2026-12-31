import { readFile } from 'node:fs/promises';
import { APIError, type CollectionBeforeOperationHook } from 'payload';
import sharp from 'sharp';

/** Payload can omit all configured sizes for a small image, so validate its pixels before that path. */
export const validateMediaImageUpload: CollectionBeforeOperationHook<
  'media'
> = async ({ req }) => {
  const file = req.file;
  if (!file?.mimetype.startsWith('image/')) {
    return;
  }

  try {
    const data = await (async () => {
      if (file.data.length) {
        return file.data;
      }
      if (file.tempFilePath) {
        return readFile(file.tempFilePath);
      }
      return undefined;
    })();
    if (!data?.length) {
      throw new Error('Image file has no readable bytes');
    }
    await sharp(data, { failOn: 'warning' }).stats();
  } catch {
    throw new APIError(
      'Het afbeeldingsbestand is onvolledig of onleesbaar.',
      400,
    );
  }
};
