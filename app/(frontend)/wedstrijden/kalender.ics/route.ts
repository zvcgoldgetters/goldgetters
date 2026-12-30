import { findPublicMatches } from '@/features/matches/data';
import { buildMatchesIcalFeed } from '@/lib/ical';
import { getSiteUrl } from '@/lib/site-url';

export const revalidate = 3600;

// eslint-disable-next-line @typescript-eslint/naming-convention
export async function GET(_request: Request): Promise<Response> {
  // eslint-disable-line @typescript-eslint/no-unused-vars -- legacy query parameters are intentionally ignored
  // Calendar subscriptions are season-independent so subscribers keep receiving
  // upcoming matches as the club moves into a new season. Legacy season query
  // parameters are intentionally ignored.
  const matches = await findPublicMatches();

  const body = buildMatchesIcalFeed(matches, {
    siteUrl: getSiteUrl().origin,
  });

  return new Response(body, {
    status: 200,
    headers: {
      /* eslint-disable @typescript-eslint/naming-convention */
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="goldgetters-wedstrijden.ics"',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      /* eslint-enable @typescript-eslint/naming-convention */
    },
  });
}
