// @vitest-environment node

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../../payload/access/roles';
import { ALBUMS_PER_PAGE, findPublishedAlbums } from './data';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'goldgetters-album-index-'));
const testPrefix = randomUUID();
const integrationSetupTimeout = 120_000;
const integrationTestTimeout = 30_000;
const firstPageNumber = 1;
const secondPageNumber = 2;
const expectedPageCount = 2;
const syntheticAlbumYear = 2025;
const januaryMonthIndex = 0;

// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

describe('published album index data', () => {
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
    execFileSync('npm', ['run', 'migrate'], {
      cwd: repositoryRoot,
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    payload = await getPayload({ config: await config });
  }, integrationSetupTimeout);

  afterAll(async () => {
    await payload.destroy();
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it(
    'returns only published albums and excludes owner and photo references',
    async () => {
      const editor = await payload.create({
        collection: 'users',
        data: {
          email: `${testPrefix}@example.test`,
          password: 'TestPassword123!',
          roles: ['editor'] satisfies UserRole[],
        },
        overrideAccess: true,
      });

      const published = await payload.create({
        collection: 'albums',
        data: {
          _status: 'published',
          eventDate: '2025-03-16T00:00:00.000Z',
          owner: editor.id,
          photographer: editor.id,
          title: 'Published synthetic album',
        },
        overrideAccess: true,
      });
      await Array.from(
        { length: ALBUMS_PER_PAGE },
        (_, offset) => offset + firstPageNumber,
      ).reduce(async (previous, index) => {
        await previous;
        await payload.create({
          collection: 'albums',
          data: {
            _status: 'published',
            eventDate: new Date(
              Date.UTC(syntheticAlbumYear, januaryMonthIndex, index),
            ).toISOString(),
            title: `Synthetic album ${index}`,
          },
          overrideAccess: true,
        });
      }, Promise.resolve());

      await payload.create({
        collection: 'albums',
        data: {
          _status: 'draft',
          title: 'Unpublished synthetic album',
        },
        overrideAccess: true,
      });

      const firstPage = await findPublishedAlbums(firstPageNumber, payload);
      const secondPage = await findPublishedAlbums(secondPageNumber, payload);

      expect(firstPage.albums).toContainEqual({
        id: published.id,
        slug: `published-synthetic-album-${published.id}`,
        title: 'Published synthetic album',
        eventDate: '2025-03-16T00:00:00.000Z',
        seasonLabel: '2024-2025',
        photoCount: 0,
        coverImage: null,
      });
      expect(firstPage.albums).toHaveLength(ALBUMS_PER_PAGE);
      expect(firstPage.page).toBe(1);
      expect(firstPage.totalPages).toBe(expectedPageCount);
      expect(firstPage.hasPrevPage).toBe(false);
      expect(firstPage.hasNextPage).toBe(true);
      expect(firstPage.albums.map(({ title }) => title)).not.toContain(
        'Unpublished synthetic album',
      );
      expect(secondPage.albums).toHaveLength(firstPageNumber);
      expect(secondPage.albums[0]?.title).toBe('Synthetic album 1');
      expect(secondPage.albums[0]?.eventDate).toBe('2025-01-01T00:00:00.000Z');
      expect(secondPage.page).toBe(secondPageNumber);
      expect(secondPage.totalPages).toBe(expectedPageCount);
      expect(secondPage.hasPrevPage).toBe(true);
      expect(secondPage.hasNextPage).toBe(false);
      expect(Object.keys(firstPage.albums[0] ?? {}).sort()).toEqual([
        'coverImage',
        'eventDate',
        'id',
        'photoCount',
        'seasonLabel',
        'slug',
        'title',
      ]);
    },
    integrationTestTimeout,
  );
});
