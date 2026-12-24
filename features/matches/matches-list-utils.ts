import type { MatchStatus, PublicMatchSummary } from './data';

export type MatchTypeCategory = 'Competitie' | 'Beker' | 'Vriendschappelijk';

export const STATUS_LABELS: Record<MatchStatus, string> = {
  scheduled: 'Gepland',
  played: 'Gespeeld',
  postponed: 'Uitgesteld',
  cancelled: 'Geannuleerd',
};

export function getNoScoreStatusLabel(date: string, now = Date.now()): string {
  const matchTime = Date.parse(date);
  return Number.isFinite(matchTime) && matchTime < now
    ? 'Geen uitslag'
    : 'Gepland';
}

export const MATCH_TYPE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'all', label: 'Alle types' },
  { value: 'Competitie', label: 'Competitie' },
  { value: 'Beker', label: 'Beker' },
  { value: 'Vriendschappelijk', label: 'Vriendschappelijk' },
];

export function formatMatchTeams(match: PublicMatchSummary): string {
  if (match.homeTeamName && match.awayTeamName) {
    return `${match.homeTeamName} - ${match.awayTeamName}`;
  }
  return match.title;
}

export function isGoldgettersTeam(name: string | null): boolean {
  return name !== null && name.toLowerCase().includes('goldgetters');
}

export function getTeamInitials(name: string | null): string {
  if (!name) {
    return '?';
  }
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function classifyMatchType(
  match: PublicMatchSummary,
): MatchTypeCategory {
  const text = `${match.leagueName ?? ''} ${match.title}`.toLowerCase();
  if (text.includes('beker') || text.includes('cup')) {
    return 'Beker';
  }
  if (
    text.includes('vriendschappelijk') ||
    text.includes('friendly') ||
    text.includes('oefen') ||
    text.includes('gala')
  ) {
    return 'Vriendschappelijk';
  }
  return 'Competitie';
}

export function isTrainingOrPlaceholder(match: PublicMatchSummary): boolean {
  const text = match.title.toLowerCase();
  return (
    text.includes('training') ||
    !match.homeTeamName ||
    !match.awayTeamName ||
    match.homeTeamName.trim() === '?' ||
    match.awayTeamName.trim() === '?'
  );
}

export function computeOutcome(
  match: PublicMatchSummary,
): 'W' | 'G' | 'V' | null {
  if (match.homeScore === null || match.awayScore === null) {
    return null;
  }
  if (match.homeScore === match.awayScore) {
    return 'G';
  }
  const goldHome = isGoldgettersTeam(match.homeTeamName);
  const goldAway = isGoldgettersTeam(match.awayTeamName);
  if (!goldHome && !goldAway) {
    return null;
  }
  const goldScored = goldHome ? match.homeScore : match.awayScore;
  const oppScored = goldHome ? match.awayScore : match.homeScore;
  return goldScored > oppScored ? 'W' : 'V';
}

export function getMatchTypeTone(
  type: MatchTypeCategory,
): 'gold' | 'subtle' | 'neutral' {
  if (type === 'Beker') {
    return 'gold';
  }
  if (type === 'Vriendschappelijk') {
    return 'subtle';
  }
  return 'neutral';
}

export function getVenueMapUrl(venue: {
  mapUrl?: string | null;
  address?: string | null;
}): string | null {
  if (venue.mapUrl) {
    return venue.mapUrl;
  }
  const address = venue.address?.trim();
  if (!address) {
    return null;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export const UNASSIGNED_SEASON_CALENDAR_FILTER = 'unassigned';

export function buildCalendarSubscribeUrls(
  siteOrigin: string,
  seasonId?: string | null,
) {
  const normalizedOrigin = siteOrigin.replace(/\/+$/, '');
  const feedUrl = new URL('/wedstrijden/kalender.ics', `${normalizedOrigin}/`);
  if (seasonId) {
    feedUrl.searchParams.set('season', seasonId);
  }
  const webcalUrl = feedUrl.toString().replace(/^https?:\/\//, 'webcal://');
  const googleCalendarUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;
  return {
    webcalUrl,
    googleCalendarUrl,
    downloadUrl: `${feedUrl.pathname}${feedUrl.search}`,
  };
}
