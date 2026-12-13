import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  createResponsiveImageVariants,
  RESPONSIVE_IMAGE_QUALITY,
  RESPONSIVE_IMAGE_WIDTHS,
} from './imageVariants';

async function syntheticImage(width: number, height: number) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      // Sharp's RGB input object names these required keys r, g, and b.
      // eslint-disable-next-line id-length
      background: { r: 27, g: 91, b: 143 },
    },
  })
    .png()
    .toBuffer();
}

describe('responsive media image variants', () => {
  it('creates uncropped WebP sizes, preserves source identity, and repeats deterministically', async () => {
    const data = await syntheticImage(2000, 1000);
    const originalHash = createHash('sha256').update(data).digest('hex');
    const input = { sourceId: 'drupal-file:42', data };

    const first = await createResponsiveImageVariants(input);
    const second = await createResponsiveImageVariants(input);

    expect(RESPONSIVE_IMAGE_WIDTHS).toEqual([480, 960, 1600]);
    expect(RESPONSIVE_IMAGE_QUALITY).toBe(80);
    expect(
      first.map(({ sizeName, width, height, mimeType, sourceId }) => ({
        sizeName,
        width,
        height,
        mimeType,
        sourceId,
      })),
    ).toEqual([
      {
        sizeName: 'w480',
        width: 480,
        height: 240,
        mimeType: 'image/webp',
        sourceId: input.sourceId,
      },
      {
        sizeName: 'w960',
        width: 960,
        height: 480,
        mimeType: 'image/webp',
        sourceId: input.sourceId,
      },
      {
        sizeName: 'w1600',
        width: 1600,
        height: 800,
        mimeType: 'image/webp',
        sourceId: input.sourceId,
      },
    ]);
    expect(
      first.map(({ data: bytes }) =>
        createHash('sha256').update(bytes).digest('hex'),
      ),
    ).toEqual(
      second.map(({ data: bytes }) =>
        createHash('sha256').update(bytes).digest('hex'),
      ),
    );
    expect(createHash('sha256').update(data).digest('hex')).toBe(originalHash);
  });

  it('omits sizes at or above the source width instead of enlarging or duplicating the original', async () => {
    const variants = await createResponsiveImageVariants({
      sourceId: 'drupal-file:small',
      data: await syntheticImage(700, 350),
    });

    expect(
      variants.map(({ sizeName, width, height }) => ({
        sizeName,
        width,
        height,
      })),
    ).toEqual([{ sizeName: 'w480', width: 480, height: 240 }]);
  });

  it('retains the original dimensions when it is narrower than the first size', async () => {
    await expect(
      createResponsiveImageVariants({
        sourceId: 'drupal-file:tiny',
        data: await syntheticImage(320, 160),
      }),
    ).resolves.toEqual([]);
  });

  it('preserves portrait proportions without cropping', async () => {
    const variants = await createResponsiveImageVariants({
      sourceId: 'drupal-file:portrait',
      data: await syntheticImage(1200, 2400),
    });

    expect(variants.map(({ width, height }) => ({ width, height }))).toEqual([
      { width: 480, height: 960 },
      { width: 960, height: 1920 },
    ]);
  });

  it('requires a stable source ID and rejects invalid image input', async () => {
    const data = await syntheticImage(800, 400);

    await expect(
      createResponsiveImageVariants({ sourceId: ' ', data }),
    ).rejects.toThrow('A stable source ID is required');
    await expect(
      createResponsiveImageVariants({
        sourceId: 'drupal-file:bad',
        data: Buffer.from('not an image'),
      }),
    ).rejects.toThrow();
  });
});
