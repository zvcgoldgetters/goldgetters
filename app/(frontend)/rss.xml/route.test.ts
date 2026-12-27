import { afterEach, describe, expect, it, vi } from 'vitest';
import { listPublishedNews } from '@/features/news/list-data';
import { GET } from './route';

vi.mock('@/features/news/list-data', () => ({ listPublishedNews: vi.fn() }));

const emptyListing = {
  articles: [],
  currentPage: 1,
  totalPages: 1,
  totalArticles: 0,
};
const article = {
  id: '42',
  title: 'Wedstrijd & café <finale> 🏆\u0001',
  slug: 'wedstrijd-é',
  excerpt: 'Lees <meer> & volg de club.',
  publishedAt: '2026-10-04T12:00:00.000Z',
  image: null,
  readingTimeMinutes: 1,
};
const RSS_TYPE = 'application/rss+xml; charset=utf-8';

async function readFeed() {
  const response = await GET();
  expect(response.headers.get('content-type')).toBe(RSS_TYPE);
  expect(response.headers.get('cache-control')).toBe(
    'public, max-age=0, must-revalidate',
  );
  const xml = new DOMParser().parseFromString(
    await response.text(),
    'application/xml',
  );
  expect(xml.querySelector('parsererror')).toBeNull();
  expect(xml.documentElement.getAttribute('version')).toBe('2.0');
  return xml;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe('public news RSS', () => {
  it('uses the bounded published listing and escapes readable XML with canonical URLs', async () => {
    vi.stubEnv('PAYLOAD_SERVER_URL', 'https://goldgetters.be');
    vi.mocked(listPublishedNews).mockResolvedValue({
      ...emptyListing,
      articles: [article, { ...article, id: '43', slug: '..' }],
    });
    const xml = await readFeed();
    expect(listPublishedNews).toHaveBeenCalledExactlyOnceWith(1);
    expect(xml.querySelector('channel > link')?.textContent).toBe(
      'https://goldgetters.be/nieuws',
    );
    expect(
      xml
        .getElementsByTagNameNS('http://www.w3.org/2005/Atom', 'link')
        .item(0)
        ?.getAttribute('href'),
    ).toBe('https://goldgetters.be/rss.xml');
    expect(xml.querySelectorAll('item')).toHaveLength(1);
    expect(xml.querySelector('item > title')?.textContent).toBe(
      'Wedstrijd & café <finale> 🏆',
    );
    expect(xml.querySelector('item > link')?.textContent).toBe(
      'https://goldgetters.be/nieuws/wedstrijd-%C3%A9',
    );
    expect(xml.querySelector('item > guid')?.textContent).toBe(
      'goldgetters-news:42',
    );
    expect(xml.querySelector('item > description')?.textContent).toBe(
      'Lees &lt;meer&gt; &amp; volg de club.',
    );
    expect(xml.querySelector('item > pubDate')?.textContent).toBe(
      'Sun, 04 Oct 2026 12:00:00 GMT',
    );
  });

  it('renders an empty feed and reads updated listing data on each response', async () => {
    vi.mocked(listPublishedNews)
      .mockResolvedValueOnce(emptyListing)
      .mockResolvedValueOnce({
        ...emptyListing,
        articles: [{ ...article, publishedAt: null }],
      });
    expect((await readFeed()).querySelector('item')).toBeNull();
    const updated = await readFeed();
    expect(updated.querySelector('item')).toBeTruthy();
    expect(updated.querySelector('item > pubDate')).toBeNull();
  });
});
