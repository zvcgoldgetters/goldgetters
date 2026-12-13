import sharp, { type Metadata } from 'sharp';

export const RESPONSIVE_IMAGE_WIDTHS = [480, 960, 1600] as const;
export const RESPONSIVE_IMAGE_QUALITY = 80;

export type ResponsiveImageVariant = {
  sourceId: string;
  sizeName: `w${(typeof RESPONSIVE_IMAGE_WIDTHS)[number]}`;
  width: number;
  height: number;
  mimeType: 'image/webp';
  data: Buffer;
};

/**
 * Build deterministic, uncropped WebP derivatives for an imported image.
 * The original remains the source of truth and is never returned as a variant.
 */
export async function createResponsiveImageVariants(input: {
  sourceId: string;
  data: Buffer;
}): Promise<ResponsiveImageVariant[]> {
  if (!input.sourceId.trim()) {
    throw new TypeError('A stable source ID is required for image variants');
  }
  if (!input.data.length) {
    throw new TypeError('Image data is required for image variants');
  }

  const metadata: Metadata = await sharp(input.data, { failOn: 'warning' })
    .metadata()
    .catch((error: unknown) => {
      throw new TypeError('Image data must be a readable, complete image', {
        cause: error,
      });
    });
  if (
    !metadata.width ||
    !metadata.height ||
    (metadata.pages && metadata.pages > 1)
  ) {
    throw new TypeError(
      'A readable, still image is required for image variants',
    );
  }

  // Metadata alone can succeed for a truncated image. Decode pixels even when
  // the source is too small to produce a derivative so corrupt originals fail
  // validation before a caller accepts them.
  await sharp(input.data, { failOn: 'warning' })
    .stats()
    .catch((error: unknown) => {
      throw new TypeError('Image data must be a readable, complete image', {
        cause: error,
      });
    });

  const sourceWidth =
    metadata.orientation &&
    metadata.orientation >= 5 &&
    metadata.orientation <= 8
      ? metadata.height
      : metadata.width;
  return Promise.all(
    RESPONSIVE_IMAGE_WIDTHS.filter((width) => sourceWidth > width).map(
      async (width) => {
        const { data, info } = await sharp(input.data)
          .rotate()
          .resize({ width, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: RESPONSIVE_IMAGE_QUALITY })
          .toBuffer({ resolveWithObject: true });

        return {
          sourceId: input.sourceId,
          sizeName: `w${width}`,
          width: info.width,
          height: info.height,
          mimeType: 'image/webp',
          data,
        };
      },
    ),
  );
}
