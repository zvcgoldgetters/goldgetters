import { listPublishedNews } from '@/features/news/list-data';
import { getSiteUrl } from '@/lib/site-url';

function escapeXml(value: string): string {
  // XML 1.0 excludes most control characters and lone UTF-16 surrogates.
  return value
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

// eslint-disable-next-line @typescript-eslint/naming-convention
export async function GET(): Promise<Response> {
  const { articles } = await listPublishedNews(1);
  const siteUrl = getSiteUrl();
  const self = escapeXml(new URL('/rss.xml', siteUrl).href);
  const index = escapeXml(new URL('/nieuws', siteUrl).href);
  const items = articles.flatMap(
    ({ id, slug, title, excerpt, publishedAt }) => {
      const path = slug.trim();
      if (!path || path === '.' || path === '..') {
        return [];
      }

      const link = escapeXml(
        new URL(`/nieuws/${encodeURIComponent(path)}`, siteUrl).href,
      );
      const date = publishedAt ? new Date(publishedAt) : null;
      const pubDate =
        date && Number.isFinite(date.getTime())
          ? `<pubDate>${date.toUTCString()}</pubDate>`
          : '';
      // Readers can treat descriptions as HTML. Encode the plain excerpt for both layers.
      return [
        `<item><title>${escapeXml(title)}</title><link>${link}</link>` +
          `<guid isPermaLink="false">goldgetters-news:${escapeXml(id)}</guid>` +
          `<description>${escapeXml(escapeXml(excerpt))}</description>${pubDate}</item>`,
      ];
    },
  );

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>` +
      `<title>ZVC Goldgetters – Nieuws</title>` +
      `<link>${index}</link><description>Het laatste clubnieuws van ZVC Goldgetters.</description>` +
      `<language>nl-BE</language><atom:link href="${self}" rel="self" type="application/rss+xml"/>${items.join(
        '\n',
      )}</channel></rss>`,
    {
      headers: {
        /* eslint-disable @typescript-eslint/naming-convention */
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=0, must-revalidate',
        /* eslint-enable @typescript-eslint/naming-convention */
      },
    },
  );
}
