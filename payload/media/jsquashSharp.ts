import decodeJPEG from '@jsquash/jpeg/decode';
import decodePNG from '@jsquash/png/decode';
import { decodeAnimated as decodeGIFAnimated } from '@jsquash/gif/decode';
import { encodeAnimated as encodeAnimatedGIF } from '@jsquash/gif/encode';
import resizeImage from '@jsquash/resize';
import decodeWebP from '@jsquash/webp/decode';
import encodeWebP from '@jsquash/webp/encode';
import encodeAnimatedWebP from '@jsquash/webp/encode-animated';
import { fileTypeFromBuffer } from 'file-type/core';
import type sharp from 'sharp';

const RGBA_CHANNELS = 4;
const ALPHA_CHANNEL_OFFSET = 3;
const OPAQUE_ALPHA_VALUE = 255;
const DEFAULT_QUALITY = 80;

type ResizeOptions = {
  width?: number;
  height?: number;
  fit?: string;
  withoutEnlargement?: boolean;
};
type ExtractOptions = {
  left: number;
  top: number;
  width: number;
  height: number;
};
type OutputFormat = 'gif' | 'jpeg' | 'png' | 'webp';
type AnimatedFrames = Awaited<ReturnType<typeof decodeGIFAnimated>>;
type BufferResult = {
  data: Uint8Array;
  info: {
    width: number;
    height: number;
    size: number;
    format: OutputFormat;
    channels: number;
  };
};
type PipelineState = {
  readonly input: Uint8Array;
  readonly autoOrient?: boolean;
  readonly resize?: ResizeOptions;
  readonly extract?: ExtractOptions;
  readonly format?: OutputFormat;
  readonly quality?: number;
};

function normalizeInput(input: unknown): Uint8Array {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (
    typeof input === 'object' &&
    input !== null &&
    'buffer' in input &&
    'byteLength' in input &&
    typeof input.byteLength === 'number'
  ) {
    const view = input as {
      buffer: ArrayBufferLike;
      byteOffset?: number;
      byteLength: number;
    };
    return new Uint8Array(view.buffer, view.byteOffset ?? 0, view.byteLength);
  }
  throw new Error('Shared image processing requires in-memory bytes');
}

async function decode(input: Uint8Array): Promise<{
  image: ImageData;
  format: OutputFormat;
  frames?: AnimatedFrames;
}> {
  const detected = await fileTypeFromBuffer(input);
  if (!detected) {
    throw new Error('Unsupported or invalid image signature');
  }
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  if (detected.mime === 'image/jpeg') {
    return { image: await decodeJPEG(copy.buffer), format: 'jpeg' };
  }
  if (detected.mime === 'image/png') {
    return { image: await decodePNG(copy.buffer), format: 'png' };
  }
  if (detected.mime === 'image/webp') {
    return { image: await decodeWebP(copy.buffer), format: 'webp' };
  }
  if (detected.mime === 'image/gif') {
    const frames = await decodeGIFAnimated(copy.buffer);
    if (!frames.frames.length) {
      throw new Error('GIF has no frames');
    }
    return { image: frames.frames[0].imageData, format: 'gif', frames };
  }
  throw new Error(`Unsupported image type: ${detected.mime}`);
}

async function encodeProcessedFrames(
  frames: readonly { imageData: ImageData; duration: number }[],
  format: OutputFormat,
  loopCount: number | undefined,
  quality: number,
): Promise<ArrayBuffer> {
  if (frames.length === 1 || (format !== 'webp' && format !== 'gif')) {
    return encodeImage(frames[0].imageData, format, quality);
  }
  if (format === 'webp') {
    return encodeAnimatedWebP({ frames, loopCount }, { quality });
  }
  return encodeAnimatedGIF({ frames, loopCount });
}

function crop(source: ImageData, rect: ExtractOptions): ImageData {
  const left = Math.max(0, Math.min(source.width - 1, Math.floor(rect.left)));
  const top = Math.max(0, Math.min(source.height - 1, Math.floor(rect.top)));
  const width = Math.min(Math.floor(rect.width), source.width - left);
  const height = Math.min(Math.floor(rect.height), source.height - top);
  if (width < 1 || height < 1) {
    throw new Error('Crop bounds are outside the source image');
  }
  const data = new Uint8ClampedArray(width * height * RGBA_CHANNELS);
  Array.from({ length: height }, (_unused, row) => {
    const from = ((top + row) * source.width + left) * RGBA_CHANNELS;
    data.set(
      source.data.subarray(from, from + width * RGBA_CHANNELS),
      row * width * RGBA_CHANNELS,
    );
    return undefined;
  });
  return { data, width, height, colorSpace: 'srgb' };
}

/* eslint-disable no-magic-numbers, functional/no-loop-statements, functional/no-let -- JPEG/TIFF parsing is an indexed binary stream. */
export function readExifOrientation(input: Uint8Array): number {
  if (input[0] !== 0xff || input[1] !== 0xd8) {
    return 1;
  }

  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  let offset = 2;

  // JPEG markers form a sequential binary stream, so an indexed loop avoids
  // allocating an intermediate array for potentially many metadata segments.
  while (offset + 4 <= input.byteLength) {
    if (input[offset] !== 0xff) {
      return 1;
    }

    let markerOffset = offset + 1;
    while (input[markerOffset] === 0xff) {
      markerOffset += 1;
    }
    if (markerOffset >= input.byteLength) {
      return 1;
    }
    const marker = input[markerOffset];
    offset = markerOffset + 1;
    if (marker === 0xda || marker === 0xd9) {
      return 1;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }

    if (offset + 2 > input.byteLength) {
      return 1;
    }
    const segmentLength = view.getUint16(offset);
    const segmentStart = offset + 2;
    const segmentEnd = offset + segmentLength;
    if (segmentLength < 2 || segmentEnd > input.byteLength) {
      return 1;
    }

    if (marker === 0xe1) {
      const orientation = readExifOrientationFromSegment(input, view, {
        start: segmentStart,
        end: segmentEnd,
      });
      if (orientation !== undefined) {
        return orientation;
      }
    }

    offset = segmentEnd;
  }

  return 1;
}

function readExifOrientationFromSegment(
  input: Uint8Array,
  view: DataView,
  segment: { start: number; end: number },
): number | undefined {
  const { start: segmentStart, end: segmentEnd } = segment;
  if (
    segmentEnd - segmentStart < 14 ||
    input[segmentStart] !== 0x45 ||
    input[segmentStart + 1] !== 0x78 ||
    input[segmentStart + 2] !== 0x69 ||
    input[segmentStart + 3] !== 0x66 ||
    input[segmentStart + 4] !== 0 ||
    input[segmentStart + 5] !== 0
  ) {
    return undefined;
  }

  const tiffStart = segmentStart + 6;
  const littleEndian =
    input[tiffStart] === 0x49 && input[tiffStart + 1] === 0x49;
  const bigEndian = input[tiffStart] === 0x4d && input[tiffStart + 1] === 0x4d;
  if (!littleEndian && !bigEndian) {
    return undefined;
  }
  if (
    tiffStart + 8 > segmentEnd ||
    view.getUint16(tiffStart + 2, littleEndian) !== 42
  ) {
    return undefined;
  }

  const directoryStart =
    tiffStart + view.getUint32(tiffStart + 4, littleEndian);
  if (directoryStart + 2 > segmentEnd) {
    return undefined;
  }

  const entryCount = view.getUint16(directoryStart, littleEndian);
  if (directoryStart + 2 + entryCount * 12 > segmentEnd) {
    return undefined;
  }
  const entries = Array.from({ length: entryCount }, (_unused, entryIndex) => {
    const entryStart = directoryStart + 2 + entryIndex * 12;
    return {
      tag: view.getUint16(entryStart, littleEndian),
      type: view.getUint16(entryStart + 2, littleEndian),
      count: view.getUint32(entryStart + 4, littleEndian),
      value: view.getUint16(entryStart + 8, littleEndian),
    };
  });
  const orientationEntry = entries.find(
    (entry) => entry.tag === 0x0112 && entry.type === 3 && entry.count === 1,
  );
  if (!orientationEntry) {
    return undefined;
  }
  return orientationEntry.value >= 1 && orientationEntry.value <= 8
    ? orientationEntry.value
    : undefined;
}

export function applyExifOrientation(
  image: ImageData,
  orientation: number,
): ImageData {
  if (!Number.isInteger(orientation) || orientation < 1 || orientation > 8) {
    throw new Error(`Unsupported EXIF orientation: ${orientation}`);
  }
  if (orientation === 1) {
    return image;
  }

  const swapsDimensions = orientation >= 5;
  const width = swapsDimensions ? image.height : image.width;
  const height = swapsDimensions ? image.width : image.height;
  const data = new Uint8ClampedArray(width * height * RGBA_CHANNELS);

  // Typed-array output requires writes; one pass avoids allocating pixel lists.
  for (
    let sourceIndex = 0;
    sourceIndex < image.width * image.height;
    sourceIndex += 1
  ) {
    const sourceX = sourceIndex % image.width;
    const sourceY = Math.floor(sourceIndex / image.width);
    let targetX = sourceX;
    let targetY = sourceY;
    if (orientation === 2) {
      targetX = image.width - 1 - sourceX;
    } else if (orientation === 3) {
      targetX = image.width - 1 - sourceX;
      targetY = image.height - 1 - sourceY;
    } else if (orientation === 4) {
      targetY = image.height - 1 - sourceY;
    } else if (orientation === 5) {
      targetX = sourceY;
      targetY = sourceX;
    } else if (orientation === 6) {
      targetX = image.height - 1 - sourceY;
      targetY = sourceX;
    } else if (orientation === 7) {
      targetX = image.height - 1 - sourceY;
      targetY = image.width - 1 - sourceX;
    } else if (orientation === 8) {
      targetX = sourceY;
      targetY = image.width - 1 - sourceX;
    }

    const sourceOffset = sourceIndex * RGBA_CHANNELS;
    const targetOffset = (targetY * width + targetX) * RGBA_CHANNELS;
    data.set(
      image.data.subarray(sourceOffset, sourceOffset + RGBA_CHANNELS),
      targetOffset,
    );
  }

  return { data, width, height, colorSpace: 'srgb' };
}
/* eslint-enable no-magic-numbers, functional/no-loop-statements, functional/no-let */

function targetSize(source: ImageData, options: ResizeOptions) {
  const fit = options.fit ?? 'cover';
  if (fit !== 'inside') {
    throw new Error(`Unsupported resize fit: ${fit}`);
  }
  const width = options.width ?? source.width;
  const height = options.height ?? source.height;
  const scale = Math.min(width / source.width, height / source.height);
  const scaleToUse = options.withoutEnlargement ? Math.min(1, scale) : scale;
  return {
    width: Math.max(1, Math.round(source.width * scaleToUse)),
    height: Math.max(1, Math.round(source.height * scaleToUse)),
  };
}

async function encodeImage(
  image: ImageData,
  format: OutputFormat,
  quality: number,
): Promise<ArrayBuffer> {
  if (format === 'webp') {
    return encodeWebP(image, { quality });
  }
  if (format === 'gif') {
    return encodeAnimatedGIF({ frames: [{ imageData: image, duration: 100 }] });
  }
  throw new Error(`Unsupported output format: ${format}`);
}

function isOpaque(image: ImageData): boolean {
  /* eslint-disable functional/no-loop-statements, functional/no-let -- Scan alpha bytes directly and stop at the first transparent pixel. */
  for (
    let index = ALPHA_CHANNEL_OFFSET;
    index < image.data.length;
    index += RGBA_CHANNELS
  ) {
    if (image.data[index] !== OPAQUE_ALPHA_VALUE) {
      return false;
    }
  }
  /* eslint-enable functional/no-loop-statements, functional/no-let */
  return true;
}

class SharedImagePipeline {
  constructor(private readonly state: PipelineState) {}

  clone() {
    return new SharedImagePipeline({ ...this.state });
  }

  rotate(angle?: number) {
    if (angle !== undefined) {
      throw new Error('Image processing only supports EXIF auto-orientation');
    }
    return new SharedImagePipeline({ ...this.state, autoOrient: true });
  }

  resize(options: ResizeOptions) {
    return new SharedImagePipeline({ ...this.state, resize: options });
  }

  extract(options: ExtractOptions) {
    return new SharedImagePipeline({ ...this.state, extract: options });
  }

  toFormat(format: string, options?: { quality?: number }) {
    if (format !== 'webp') {
      throw new Error(`Unsupported output format: ${format}`);
    }
    return new SharedImagePipeline({
      ...this.state,
      format,
      quality: options?.quality,
    });
  }

  async metadata() {
    const decoded = await decode(this.state.input);
    const { image, format } = decoded;
    return {
      width: image.width,
      height: image.height,
      channels: RGBA_CHANNELS,
      format,
      orientation: readExifOrientation(this.state.input),
      ...(format === 'gif'
        ? { pages: decoded.frames?.frames.length ?? 1 }
        : {}),
    };
  }

  async stats() {
    const decoded = await decode(this.state.input);
    const { image } = decoded;
    return {
      channels: RGBA_CHANNELS,
      isOpaque: isOpaque(image),
      isProgressive: false,
      isPalette: false,
      pages: decoded.frames?.frames.length ?? 1,
      width: image.width,
      height: image.height,
    };
  }

  async toBuffer(options?: {
    resolveWithObject?: boolean;
  }): Promise<Uint8Array | BufferResult> {
    const decoded = await decode(this.state.input);
    const frames = decoded.frames?.frames ?? [
      { imageData: decoded.image, duration: 100 },
    ];
    const processedFrames = await Promise.all(
      frames.map(async (frame) => {
        const oriented = this.state.autoOrient
          ? applyExifOrientation(
              frame.imageData,
              readExifOrientation(this.state.input),
            )
          : frame.imageData;
        const resized = this.state.resize
          ? await resizeImage(oriented, {
              ...targetSize(oriented, this.state.resize),
              method: 'lanczos3',
            })
          : oriented;
        return {
          imageData: this.state.extract
            ? crop(resized, this.state.extract)
            : resized,
          duration: frame.duration,
        };
      }),
    );
    const image = processedFrames[0].imageData;
    const format = this.state.format ?? decoded.format;
    const quality = this.state.quality ?? DEFAULT_QUALITY;
    const encoded = await encodeProcessedFrames(
      processedFrames,
      format,
      decoded.frames?.loopCount,
      quality,
    );
    const data = new Uint8Array(encoded);
    if (!options?.resolveWithObject) {
      return data;
    }
    return {
      data,
      info: {
        width: image.width,
        height: image.height,
        size: data.byteLength,
        format,
        channels: RGBA_CHANNELS,
        ...(processedFrames.length > 1
          ? { pages: processedFrames.length }
          : {}),
      },
    };
  }
}

/** Payload's upload generator uses this subset of Sharp's fluent interface. */
export const jsquashSharp = ((input?: unknown) =>
  new SharedImagePipeline({
    input: normalizeInput(input),
  })) as unknown as typeof sharp;
