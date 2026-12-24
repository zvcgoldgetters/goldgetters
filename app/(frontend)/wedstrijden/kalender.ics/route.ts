import { findPublicMatches } from '@/features/matches/data';
import { buildMatchesIcalFeed } from '@/lib/ical';
import { getSiteUrl } from '@/lib/seo';

export const revalidate = 3600;

// eslint-disable-next-line @typescript-eslint/naming-convention
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const seasonFilter = searchParams.get('season')?.trim() || null;
  const matches = await findPublicMatches();
  const filteredMatches = matches.filter((match) => {
    if (seasonFilter === null) {
      return true;
    }
    if (seasonFilter === 'unassigned') {
      return !match.seasonId;
    }
    return match.seasonId === seasonFilter;
  });

  const calendarName =
    seasonFilter && filteredMatches[0]?.seasonName
      ? `ZVC Goldgetters ${filteredMatches[0].seasonName}`
      : 'ZVC Goldgetters';

  const body = buildMatchesIcalFeed(filteredMatches, {
    siteUrl: getSiteUrl().origin,
    calendarName,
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
