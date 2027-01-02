import { beforeEach, describe, expect, it, vi } from 'vitest';

const find = vi.fn();
const getPayload = vi.fn(() => Promise.resolve({ find }));
const unstableCacheMock = vi.fn((fn: (page: number) => Promise<unknown>) => fn);

vi.mock('next/cache', () => ({
  // eslint-disable-next-line @typescript-eslint/naming-convention
  unstable_cache: unstableCacheMock,
}));
vi.mock('payload', () => ({ getPayload }));
vi.mock('@/payload/config/requestPayloadConfig', () => ({
  getRequestPayloadConfig: () => Promise.resolve({}),
}));

describe('listPublishedNews', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('selects only published listing fields and emits a safe excerpt and approved variant', async () => {
    find.mockResolvedValue({
      docs: [
        {
          id: 12,
          title: 'Wedstrijdverslag',
          slug: 'wedstrijdverslag',
          publishedAt: new Date('2026-03-10T12:00:00.000Z'),
          body: {
            root: {
              type: 'root',
              children: [
                {
                  type: 'paragraph',
                  children: [{ type: 'text', text: 'Veilige clubupdate.' }],
                },
              ],
            },
            privateNote: 'must not be returned',
          },
          image: {
            id: 8,
            mimeType: 'image/webp',
            alt: 'Wedstrijd in de zaal',
            sizes: {
              w960: { filename: 'published-variant.webp' },
            },
          },
          owner: { email: 'private@example.invalid' },
        },
      ],
      totalPages: 1,
    });

    const { listPublishedNews, PUBLIC_NEWS_PAGE_SIZE } =
      await import('./list-data');
    const result = await listPublishedNews(1);

    expect(getPayload).toHaveBeenCalledOnce();
    expect(find).toHaveBeenCalledWith({
      collection: 'news',
      draft: false,
      depth: 1,
      limit: PUBLIC_NEWS_PAGE_SIZE,
      overrideAccess: true,
      page: 1,
      select: {
        id: true,
        title: true,
        slug: true,
        publishedAt: true,
        body: true,
        image: true,
      },
      sort: ['-publishedAt', '-id'],
      where: { _status: { equals: 'published' } },
    });
    expect(result).toEqual({
      articles: [
        {
          id: '12',
          title: 'Wedstrijdverslag',
          slug: 'wedstrijdverslag',
          publishedAt: '2026-03-10T12:00:00.000Z',
          excerpt: 'Veilige clubupdate.',
          readingTimeMinutes: 1,
          image: {
            src: '/api/media/file/published-variant.webp',
            alt: 'Wedstrijd in de zaal',
          },
        },
      ],
      currentPage: 1,
      totalPages: 1,
      totalArticles: 1,
    });
    expect(JSON.stringify(result)).not.toContain('private@example.invalid');
    expect(JSON.stringify(result)).not.toContain('must not be returned');
  });

  it('drops malformed documents and omits unpopulated or non-image media', async () => {
    find.mockResolvedValue({
      docs: [
        {
          id: 'published-no-date',
          title: 'Club update',
          slug: 'club-update',
          body: { root: { children: [] } },
          image: 12,
        },
        {
          id: 'non-image',
          title: 'Bericht met bestand',
          slug: 'bericht-met-bestand',
          image: {
            mimeType: 'application/pdf',
            sizes: { w960: { filename: 'document.pdf' } },
          },
        },
        {
          id: 'malformed-image-shape',
          title: 'Bericht met ongeldige media',
          slug: 'ongeldige-media',
          image: {
            mimeType: 'image/webp',
            sizes: [{ filename: 'not-an-object.webp' }],
          },
        },
        {
          id: 'malformed-image-variant',
          title: 'Bericht met ongeldige variant',
          slug: 'ongeldige-variant',
          image: {
            mimeType: 'image/webp',
            sizes: { w960: 'not-an-object.webp' },
          },
        },
        { id: 'missing-title', slug: 'invalid' },
      ],
      totalPages: 1,
    });

    const { listPublishedNews } = await import('./list-data');
    await expect(listPublishedNews(1)).resolves.toMatchObject({
      articles: [
        {
          id: 'published-no-date',
          title: 'Club update',
          slug: 'club-update',
          publishedAt: null,
          excerpt: '',
          image: null,
        },
        {
          id: 'non-image',
          title: 'Bericht met bestand',
          image: null,
        },
        {
          id: 'malformed-image-shape',
          title: 'Bericht met ongeldige media',
          image: null,
        },
        {
          id: 'malformed-image-variant',
          title: 'Bericht met ongeldige variant',
          image: null,
        },
      ],
    });
  });

  it('extracts plain text and caps excerpts near 150 characters', async () => {
    const longText = Array.from({ length: 40 }, () => 'wedstrijdverslag').join(
      ' ',
    );
    find.mockResolvedValue({
      docs: [
        {
          id: 1,
          title: 'Voorbeschouwing',
          slug: 'voorbeschouwing',
          body: {
            root: {
              type: 'root',
              children: [
                {
                  type: 'paragraph',
                  children: [{ type: 'text', text: longText }],
                },
              ],
            },
          },
        },
      ],
      totalPages: 1,
    });

    const { listPublishedNews } = await import('./list-data');
    const result = await listPublishedNews(1);
    const excerpt = result.articles[0]?.excerpt ?? '';

    expect(excerpt.length).toBeLessThanOrEqual(150);
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt).not.toContain('{');
  });

  it('makes published articles beyond the first page reachable', async () => {
    const documents = Array.from({ length: 13 }, (_, index) => ({
      id: `news-${index + 1}`,
      title: `Article ${index + 1}`,
      slug: `article-${index + 1}`,
      publishedAt: new Date(
        `2026-03-${String(index + 1).padStart(2, '0')}T12:00:00.000Z`,
      ),
      body: { root: { children: [{ text: 'Update' }] } },
      image: null,
      owner: { email: 'private@example.invalid' },
    }));
    find.mockImplementation(({ page }: { page: number }) =>
      Promise.resolve({
        docs: documents.slice((page - 1) * 12, page * 12),
        totalPages: 2,
      }),
    );

    const { listPublishedNews, PUBLIC_NEWS_PAGE_SIZE } =
      await import('./list-data');
    const firstPage = await listPublishedNews(1);
    const secondPage = await listPublishedNews(2);

    expect(firstPage.articles).toHaveLength(PUBLIC_NEWS_PAGE_SIZE);
    expect(firstPage.currentPage).toBe(1);
    expect(firstPage.totalPages).toBe(2);
    expect(secondPage.articles).toHaveLength(1);
    expect(secondPage.articles[0]?.title).toBe('Article 13');
    expect(secondPage.currentPage).toBe(2);
    expect(secondPage.totalPages).toBe(2);
    expect(find).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ page: 2 }),
    );
    expect(
      JSON.stringify([...firstPage.articles, ...secondPage.articles]),
    ).not.toContain('private@example.invalid');
  });

  it('clamps a requested page to the last available page', async () => {
    find.mockResolvedValue({
      docs: [
        {
          id: 'news-13',
          title: 'Article 13',
          slug: 'article-13',
          body: { root: { children: [{ text: 'Update' }] } },
          image: null,
        },
      ],
      totalPages: 2,
    });

    const { listPublishedNews } = await import('./list-data');
    const result = await listPublishedNews(999);

    expect(result.currentPage).toBe(2);
    expect(result.totalPages).toBe(2);
    expect(find).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 2 }),
    );
  });

  it('retries transient query failures via withTransientRetry', async () => {
    const transientError = new Error('fetch failed');
    const customFind = vi
      .fn()
      .mockRejectedValueOnce(transientError)
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'news-recovered',
            title: 'Recovered article',
            slug: 'recovered-article',
            body: null,
            image: null,
          },
        ],
        totalPages: 1,
      });

    const { listPublishedNews } = await import('./list-data');
    const result = await listPublishedNews(1, { find: customFind });

    expect(customFind).toHaveBeenCalledTimes(2);
    expect(result.articles[0]?.title).toBe('Recovered article');
  });

  it('normalizes invalid page query values', async () => {
    const { parseNewsPage } = await import('./list-data');

    expect(parseNewsPage('2')).toBe(2);
    expect(parseNewsPage('0')).toBe(1);
    expect(parseNewsPage('-2')).toBe(1);
    expect(parseNewsPage('2.5')).toBe(1);
    expect(parseNewsPage('9007199254740992')).toBe(1);
    expect(parseNewsPage(['2', '3'])).toBe(1);
    expect(parseNewsPage(undefined)).toBe(1);
  });
});
