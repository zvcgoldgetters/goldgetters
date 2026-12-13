// @vitest-environment node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const animatedGifFixture = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAABAAAALAAAAAABAAEAAAICRAEAIfkEAAEAAAAsAAAAAAEAAQAAAgJMAQA7',
  'base64',
);

// Test hooks initialize these before each case and dispose them afterward.
// eslint-disable-next-line functional/no-let
let directory = '';
// eslint-disable-next-line functional/no-let
let mediaDirectory = '';
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

async function syntheticPng(width: number, height: number) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      // Sharp's RGB input uses these three required property names.
      // eslint-disable-next-line id-length
      background: { r: 27, g: 91, b: 143 },
    },
  })
    .png()
    .toBuffer();
}

async function upload(
  data: Buffer,
  name: string,
  mimetype: string,
  legacyFileId = 9001,
) {
  return payload.create({
    collection: 'media',
    data: { alt: name, legacyFileId },
    file: { data, mimetype, name, size: data.byteLength },
    overrideAccess: true,
  });
}

function fileHash(path: string) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function originalPath(filename: unknown) {
  if (typeof filename !== 'string' || !filename) {
    throw new Error('Payload did not record an original filename');
  }
  return join(mediaDirectory, filename);
}

describe('Payload native responsive media uploads', () => {
  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'payload-native-media-'));
    mediaDirectory = join(directory, 'media');
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'synthetic-media-test-secret');
    vi.stubEnv('S3_ENABLED', 'false');

    execFileSync('npm', ['run', 'migrate'], {
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    const resolvedConfig = await config;
    const collections = resolvedConfig.collections.map((collection) => {
      if (collection.slug !== 'media') {
        return collection;
      }
      if (!collection.upload || typeof collection.upload !== 'object') {
        throw new Error('Media upload collection configuration is missing');
      }
      return {
        ...collection,
        upload: { ...collection.upload, staticDir: mediaDirectory },
      };
    });
    if (!collections.some((collection) => collection.slug === 'media')) {
      throw new Error('Media upload collection configuration is missing');
    }
    payload = await getPayload({ config: { ...resolvedConfig, collections } });
  }, 120_000);

  afterAll(async () => {
    if (payload) {
      await payload.destroy();
    }
    vi.unstubAllEnvs();
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('creates native WebP sizes, preserves the source and stable source ID', async () => {
    const source = await syntheticPng(2000, 1000);
    const uploaded = await upload(
      source,
      'synthetic-large.png',
      'image/png',
      9001,
    );
    const sizes = uploaded.sizes as Record<
      string,
      { filename?: string; width?: number; height?: number; mimeType?: string }
    >;

    expect(uploaded.legacyFileId).toBe(9001);
    expect(
      ['w480', 'w960', 'w1600'].map((name) => ({
        width: sizes[name]?.width,
        height: sizes[name]?.height,
        mimeType: sizes[name]?.mimeType,
      })),
    ).toEqual([
      { width: 480, height: 240, mimeType: 'image/webp' },
      { width: 960, height: 480, mimeType: 'image/webp' },
      { width: 1600, height: 800, mimeType: 'image/webp' },
    ]);
    expect(fileHash(originalPath(uploaded.filename))).toBe(
      createHash('sha256').update(source).digest('hex'),
    );
  }, 120_000);

  it('does not upscale undersized sources and preserves the original', async () => {
    const source = await syntheticPng(320, 160);
    const uploaded = await upload(source, 'synthetic-small.png', 'image/png');
    const sizes = uploaded.sizes as Record<
      string,
      { filename?: string; width?: number; height?: number; mimeType?: string }
    >;

    expect(
      ['w480', 'w960', 'w1600'].map((name) => ({
        width: sizes[name]?.width,
        height: sizes[name]?.height,
        mimeType: sizes[name]?.mimeType,
      })),
    ).toEqual(
      Array.from({ length: 3 }, () => ({
        width: 320,
        height: 160,
        mimeType: 'image/webp',
      })),
    );
    expect(fileHash(originalPath(uploaded.filename))).toBe(
      createHash('sha256').update(source).digest('hex'),
    );
  }, 120_000);

  it('rejects a truncated small image whose header still exposes dimensions', async () => {
    const complete = await syntheticPng(320, 160);
    const truncated = complete.subarray(0, complete.length - 20);
    await expect(sharp(truncated).metadata()).resolves.toMatchObject({
      width: 320,
      height: 160,
    });

    const beforeCount = await payload.count({
      collection: 'media',
      overrideAccess: true,
    });
    const filesBefore = readdirSync(mediaDirectory);
    await expect(
      upload(truncated, 'synthetic-truncated.png', 'image/png'),
    ).rejects.toMatchObject({ status: 400 });
    expect(
      await payload.count({ collection: 'media', overrideAccess: true }),
    ).toMatchObject({ totalDocs: beforeCount.totalDocs });
    expect(readdirSync(mediaDirectory)).toEqual(filesBefore);
  }, 120_000);

  it('retains all animated GIF frames in native WebP variants', async () => {
    const source = await sharp(animatedGifFixture, { animated: true })
      .resize({ width: 600, height: 300, fit: 'fill' })
      .gif()
      .toBuffer();
    await expect(
      sharp(source, { animated: true }).metadata(),
    ).resolves.toMatchObject({
      pages: 2,
    });
    const uploaded = await upload(
      source,
      'synthetic-animation.gif',
      'image/gif',
    );
    const sizes = uploaded.sizes as Record<string, { filename?: string }>;
    const variant = await sharp(
      join(mediaDirectory, sizes.w480.filename ?? ''),
      {
        animated: true,
      },
    ).metadata();

    expect(variant).toMatchObject({ format: 'webp', pages: 2 });
    const storedOriginal = await sharp(originalPath(uploaded.filename), {
      animated: true,
    }).metadata();
    expect(storedOriginal).toMatchObject({ format: 'gif', pages: 2 });
  }, 120_000);

  it('applies EXIF orientation before calculating responsive dimensions', async () => {
    const source = await sharp(await syntheticPng(2000, 1000))
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const uploaded = await upload(
      source,
      'synthetic-oriented.jpg',
      'image/jpeg',
    );
    const sizes = uploaded.sizes as Record<
      string,
      { filename?: string; width?: number; height?: number }
    >;

    expect(sizes.w480).toMatchObject({ width: 480, height: 960 });
    expect(sizes.w960).toMatchObject({ width: 960, height: 1920 });
    expect(sizes.w1600).toMatchObject({ width: 1000, height: 2000 });
    expect(fileHash(originalPath(uploaded.filename))).toBe(
      createHash('sha256').update(source).digest('hex'),
    );
  }, 120_000);
});
