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
import { listPublishedNews, PUBLIC_NEWS_PAGE_SIZE } from './list-data';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'goldgetters-news-list-'));
const testPrefix = randomUUID();
const integrationSetupTimeout = 120_000;
const integrationTestTimeout = 30_000;
const firstPageNumber = 1;
const secondPageNumber = firstPageNumber + 1;
const integrationArticleCount = 13;
const existingPublishedArticleCount = 1;
const publicationYear = 2026;
const publicationMonth = 2;
const expectedKeys = [
  'excerpt',
  'id',
  'image',
  'publishedAt',
  'readingTimeMinutes',
  'slug',
  'title',
];

// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

describe('published news listing data', () => {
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
    'returns only published news, omits private fields, and selects approved media variants',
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

      const onePixelPng = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      );
      const uploadedMedia = await payload.create({
        collection: 'media',
        data: {
          alt: 'Synthetic news cover',
        },
        file: {
          data: onePixelPng,
          mimetype: 'image/png',
          name: 'news-cover.png',
          size: onePixelPng.byteLength,
        },
        overrideAccess: true,
      });

      const publishedWithImage = await payload.create({
        collection: 'news',
        data: {
          _status: 'published',
          title: 'Published synthetic news',
          slug: `published-synthetic-news-${testPrefix}`,
          publishedAt: '2026-03-10T12:00:00.000Z',
          owner: editor.id,
          image: uploadedMedia.id,
          body: {
            root: {
              type: 'root',
              direction: 'ltr',
              format: '',
              indent: 0,
              version: 1,
              children: [
                {
                  type: 'paragraph',
                  direction: 'ltr',
                  format: '',
                  indent: 0,
                  version: 1,
                  children: [
                    {
                      type: 'text',
                      detail: 0,
                      format: 0,
                      mode: 'normal',
                      style: '',
                      text: 'Veilig gepubliceerd clubnieuws.',
                      version: 1,
                    },
                  ],
                },
              ],
            },
          },
        },
        overrideAccess: true,
      });

      await payload.create({
        collection: 'news',
        data: {
          _status: 'draft',
          title: 'Draft synthetic news',
          slug: `draft-synthetic-news-${testPrefix}`,
          owner: editor.id,
        },
        overrideAccess: true,
      });

      const page = await listPublishedNews(firstPageNumber, payload);

      expect(page.currentPage).toBe(firstPageNumber);
      expect(page.totalPages).toBe(firstPageNumber);
      expect(page.articles).toHaveLength(1);
      expect(page.articles.map(({ title }) => title)).not.toContain(
        'Draft synthetic news',
      );
      expect(JSON.stringify(page)).not.toContain(`${testPrefix}@example.test`);

      const [article] = page.articles;
      expect(article.id).toBe(String(publishedWithImage.id));
      expect(article.title).toBe('Published synthetic news');
      expect(article.excerpt).toBe('Veilig gepubliceerd clubnieuws.');
      expect(Object.keys(article).sort()).toEqual(expectedKeys);
      expect(article.image?.alt).toBe('Synthetic news cover');
      expect(article.image?.src).toMatch(/^\/api\/media\/file\//);
    },
    integrationTestTimeout,
  );

  it(
    'paginates seeded published records across the real Payload listing query',
    async () => {
      const owner = await payload.create({
        collection: 'users',
        data: {
          email: `pagination-${testPrefix}@example.test`,
          password: 'TestPassword123!',
          roles: ['editor'] satisfies UserRole[],
        },
        overrideAccess: true,
      });
      const body = {
        root: {
          type: 'root' as const,
          direction: 'ltr' as const,
          format: '' as const,
          indent: 0,
          version: 1,
          children: [],
        },
      };

      await Promise.all(
        Array.from({ length: integrationArticleCount }, (_, index) =>
          payload.create({
            collection: 'news',
            data: {
              _status: 'published',
              title: `Seeded news ${index + 1}`,
              slug: `seeded-news-${testPrefix}-${index + 1}`,
              publishedAt: new Date(
                Date.UTC(
                  publicationYear,
                  publicationMonth,
                  integrationArticleCount - index,
                ),
              ).toISOString(),
              owner: owner.id,
              body,
            },
            overrideAccess: true,
          }),
        ),
      );

      const firstPage = await listPublishedNews(firstPageNumber, payload);
      const secondPage = await listPublishedNews(secondPageNumber, payload);

      expect(firstPage.articles).toHaveLength(PUBLIC_NEWS_PAGE_SIZE);
      expect(firstPage.totalArticles).toBe(
        integrationArticleCount + existingPublishedArticleCount,
      );
      expect(firstPage.articles[0]?.title).toBe('Seeded news 1');
      expect(secondPage.articles).toHaveLength(
        integrationArticleCount +
          existingPublishedArticleCount -
          PUBLIC_NEWS_PAGE_SIZE,
      );
      expect(secondPage.articles.map(({ title }) => title)).toContain(
        'Seeded news 13',
      );
    },
    integrationTestTimeout,
  );
});
