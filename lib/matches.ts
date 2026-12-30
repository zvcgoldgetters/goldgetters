export type MatchStatus = 'scheduled' | 'played' | 'postponed' | 'cancelled';
export type MatchOutcome = 'W' | 'G' | 'V';

export function isGoldgettersTeam(
  name: string | null,
  slug: string | null = null,
): boolean {
  const normalizedSlug = slug?.trim().toLowerCase() ?? '';
  if (
    normalizedSlug === 'goldgetters' ||
    normalizedSlug === 'zvc-goldgetters'
  ) {
    return true;
  }
  const normalizedName = name?.trim().toLowerCase() ?? '';
  return normalizedName.includes('goldgetters');
}

type MatchScore = {
  homeScore: number | null;
  awayScore: number | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  homeTeamSlug?: string | null;
  awayTeamSlug?: string | null;
};

export function computeMatchOutcome(match: MatchScore): MatchOutcome | null {
  if (match.homeScore === null || match.awayScore === null) {
    return null;
  }
  if (match.homeScore === match.awayScore) {
    return 'G';
  }

  const home = isGoldgettersTeam(match.homeTeamName, match.homeTeamSlug);
  const away = isGoldgettersTeam(match.awayTeamName, match.awayTeamSlug);
  if (!home && !away) {
    return null;
  }
  return (
    home ? match.homeScore > match.awayScore : match.awayScore > match.homeScore
  )
    ? 'W'
    : 'V';
}
