/* eslint-disable no-magic-numbers -- JPEG/TIFF fixture offsets are format constants. */
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  applyExifOrientation,
  jsquashSharp,
  readExifOrientation,
} from './jsquashSharp';

function addExifOrientation(
  jpeg: Uint8Array,
  orientation: number,
  littleEndian = true,
): Uint8Array {
  const tiff = new Uint8Array(26);
  const tiffView = new DataView(tiff.buffer);
  tiffView.setUint8(0, littleEndian ? 0x49 : 0x4d);
  tiffView.setUint8(1, littleEndian ? 0x49 : 0x4d);
  tiffView.setUint16(2, 42, littleEndian);
  tiffView.setUint32(4, 8, littleEndian);
  tiffView.setUint16(8, 1, littleEndian);
  tiffView.setUint16(10, 0x0112, littleEndian);
  tiffView.setUint16(12, 3, littleEndian);
  tiffView.setUint32(14, 1, littleEndian);
  tiffView.setUint16(18, orientation, littleEndian);

  const payload = new Uint8Array(6 + tiff.byteLength);
  payload.set([0x45, 0x78, 0x69, 0x66, 0, 0]);
  payload.set(tiff, 6);

  const result = new Uint8Array(jpeg.byteLength + payload.byteLength + 4);
  const resultView = new DataView(result.buffer);
  result.set(jpeg.subarray(0, 2));
  resultView.setUint8(2, 0xff);
  resultView.setUint8(3, 0xe1);
  resultView.setUint16(4, payload.byteLength + 2);
  result.set(payload, 6);
  result.set(jpeg.subarray(2), payload.byteLength + 6);
  return result;
}

function imageWithPixelLabels(): ImageData {
  const data = new Uint8ClampedArray([
    1, 0, 0, 255, 2, 0, 0, 255, 3, 0, 0, 255, 4, 0, 0, 255, 5, 0, 0, 255, 6, 0,
    0, 255,
  ]);
  return { data, width: 2, height: 3, colorSpace: 'srgb' };
}

describe('shared jSquash image pipeline', () => {
  it('decodes, resizes, and encodes a synthetic image as WebP', async () => {
    const source = await sharp({
      create: {
        width: 320,
        height: 240,
        channels: 3,
        // eslint-disable-next-line id-length
        background: { r: 240, g: 40, b: 35 },
      },
    })
      .jpeg()
      .toBuffer();

    const result = await jsquashSharp(source)
      .resize({ width: 64, fit: 'inside', withoutEnlargement: true })
      .toFormat('webp', { quality: 80 })
      .toBuffer({ resolveWithObject: true });

    expect(result.info).toMatchObject({
      width: 64,
      height: 48,
      format: 'webp',
    });
    expect(await sharp(result.data).metadata()).toMatchObject({
      format: 'webp',
      width: 64,
      height: 48,
    });
  });

  it('rejects file paths instead of invoking Node filesystem APIs', () => {
    expect(() => jsquashSharp('/tmp/worker-upload.jpg')).toThrow(
      'Shared image processing requires in-memory bytes',
    );
  });

  it('reports decoded metadata and opacity for opaque and transparent images', async () => {
    const opaque = await sharp({
      create: {
        width: 8,
        height: 6,
        channels: 3,
        // eslint-disable-next-line id-length
        background: { r: 240, g: 40, b: 35 },
      },
    })
      .jpeg()
      .toBuffer();
    const opaquePipeline = jsquashSharp(opaque);

    await expect(opaquePipeline.metadata()).resolves.toMatchObject({
      width: 8,
      height: 6,
      format: 'jpeg',
    });
    await expect(opaquePipeline.stats()).resolves.toMatchObject({
      isOpaque: true,
      width: 8,
      height: 6,
    });

    const transparent = await sharp({
      create: {
        width: 8,
        height: 6,
        channels: 4,
        // eslint-disable-next-line id-length
        background: { r: 240, g: 40, b: 35, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    await expect(jsquashSharp(transparent).stats()).resolves.toMatchObject({
      isOpaque: false,
      width: 8,
      height: 6,
    });
  });

  it('extracts a crop after resizing and reports the final output dimensions', async () => {
    const source = await sharp({
      create: {
        width: 20,
        height: 10,
        channels: 3,
        // eslint-disable-next-line id-length
        background: { r: 240, g: 40, b: 35 },
      },
    })
      .jpeg()
      .toBuffer();

    const result = await jsquashSharp(source)
      .resize({ width: 10, height: 10, fit: 'inside' })
      .extract({ left: 1, top: 1, width: 3, height: 2 })
      .toFormat('webp')
      .toBuffer({ resolveWithObject: true });

    expect(result.info).toMatchObject({ width: 3, height: 2, format: 'webp' });
  });

  it('rejects unsupported resize fit modes instead of treating cover as inside', async () => {
    const source = await sharp({
      create: {
        width: 20,
        height: 10,
        channels: 3,
        // eslint-disable-next-line id-length
        background: { r: 240, g: 40, b: 35 },
      },
    })
      .jpeg()
      .toBuffer();

    await expect(
      jsquashSharp(source).resize({ width: 5, height: 5 }).toBuffer(),
    ).rejects.toThrow('Unsupported resize fit: cover');
  });

  it.each([
    { orientation: 1, width: 2, height: 3, labels: [1, 2, 3, 4, 5, 6] },
    { orientation: 2, width: 2, height: 3, labels: [2, 1, 4, 3, 6, 5] },
    { orientation: 3, width: 2, height: 3, labels: [6, 5, 4, 3, 2, 1] },
    { orientation: 4, width: 2, height: 3, labels: [5, 6, 3, 4, 1, 2] },
    { orientation: 5, width: 3, height: 2, labels: [1, 3, 5, 2, 4, 6] },
    { orientation: 6, width: 3, height: 2, labels: [5, 3, 1, 6, 4, 2] },
    { orientation: 7, width: 3, height: 2, labels: [6, 4, 2, 5, 3, 1] },
    { orientation: 8, width: 3, height: 2, labels: [2, 4, 6, 1, 3, 5] },
  ])(
    'maps EXIF orientation $orientation to the expected RGBA pixels',
    ({ orientation, width, height, labels: expectedLabels }) => {
      const oriented = applyExifOrientation(
        imageWithPixelLabels(),
        orientation,
      );
      const labels = Array.from(
        { length: oriented.width * oriented.height },
        (_unused, index) => oriented.data[index * 4],
      );

      expect({
        width: oriented.width,
        height: oriented.height,
        labels,
      }).toEqual({
        width,
        height,
        labels: expectedLabels,
      });
    },
  );

  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    'reads and applies EXIF orientation %i from a JPEG APP1 segment',
    async (orientation) => {
      const jpeg = await sharp({
        create: {
          width: 2,
          height: 3,
          channels: 3,
          // eslint-disable-next-line id-length
          background: { r: 240, g: 40, b: 35 },
        },
      })
        .jpeg()
        .toBuffer();
      const source = addExifOrientation(jpeg, orientation, orientation !== 7);
      const expectedDimensions = orientation >= 5 ? [3, 2] : [2, 3];
      const result = await jsquashSharp(source)
        .rotate()
        .toFormat('webp')
        .toBuffer({ resolveWithObject: true });

      expect(readExifOrientation(source)).toBe(orientation);
      expect([result.info.width, result.info.height]).toEqual(
        expectedDimensions,
      );
    },
  );

  it('rejects output formats the Worker encoder does not support', () => {
    expect(() => jsquashSharp(new Uint8Array()).toFormat('jpeg')).toThrow(
      'Unsupported output format: jpeg',
    );
  });
});
