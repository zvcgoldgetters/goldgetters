import type { PublicAlbumSummary } from '@/features/albums/data';
import type { PublicMatchSummary } from '@/features/matches/data';
import {
  computeOutcome,
  isTrainingOrPlaceholder,
} from '@/features/matches/matches-list-utils';
import type { PublicNewsSummary } from '@/features/news/list-data';
import type {
  PublicPlayerStatsRow,
  PublicStatisticsData,
} from '@/features/statistics/data';
import type { PublicTeamPlayer, TeamHeroData } from '@/features/team/data';

export const MAX_RECENT_FORM_ITEMS = 5;
export const MAX_UPCOMING_FIXTURES = 3;
export const MAX_TOP_SCORERS = 3;
export const MAX_NEWS_PREVIEW = 3;
export const MAX_ALBUM_PREVIEW = 3;

export type LandingMatchFormItem = {
  id: string | number;
  outcome: 'W' | 'G' | 'V';
};

export type LandingMatchState = {
  featuredMatch: PublicMatchSummary | null;
  latestResult: PublicMatchSummary | null;
  upcomingMatches: PublicMatchSummary[];
  isOffseason: boolean;
  recentForm: LandingMatchFormItem[];
};

export type HomeClubTotals = {
  matchCount: number;
  totalGoalsFor: number;
};

export type HomePageData = {
  matchState: LandingMatchState;
  topScorers: PublicPlayerStatsRow[];
  clubTotals: HomeClubTotals | null;
  hero: TeamHeroData | null;
  corePlayers: PublicTeamPlayer[];
  news: PublicNewsSummary[];
  albums: PublicAlbumSummary[];
};

export function selectLandingMatchState(
  matches: readonly PublicMatchSummary[],
  now = Date.now(),
): LandingMatchState {
  const realMatches = matches.filter(
    (match) => !isTrainingOrPlaceholder(match),
  );

  const upcomingMatches = realMatches
    .filter((match) => {
      if (match.status !== 'scheduled') {
        return false;
      }
      const matchTime = Date.parse(match.date);
      return Number.isFinite(matchTime) && matchTime >= now;
    })
    .sort((first, second) => Date.parse(first.date) - Date.parse(second.date));

  const playedMatches = realMatches
    .filter((match) => {
      if (
        match.status !== 'played' ||
        match.homeScore === null ||
        match.awayScore === null
      ) {
        return false;
      }
      return Number.isFinite(Date.parse(match.date));
    })
    .sort((first, second) => Date.parse(second.date) - Date.parse(first.date));

  const recentForm: LandingMatchFormItem[] = playedMatches.flatMap((match) => {
    const outcome = computeOutcome(match);
    return outcome !== null ? [{ id: match.id, outcome }] : [];
  });

  const latestResult = playedMatches[0] ?? null;
  const boundedUpcoming = upcomingMatches.slice(0, MAX_UPCOMING_FIXTURES);

  if (upcomingMatches[0]) {
    return {
      featuredMatch: latestResult !== null ? latestResult : upcomingMatches[0],
      latestResult,
      upcomingMatches: boundedUpcoming,
      isOffseason: false,
      recentForm: recentForm.slice(0, MAX_RECENT_FORM_ITEMS),
    };
  }

  return {
    featuredMatch: latestResult,
    latestResult,
    upcomingMatches: [],
    isOffseason: playedMatches.length > 0,
    recentForm: recentForm.slice(0, MAX_RECENT_FORM_ITEMS),
  };
}

export function selectTopScorers(
  stats: Pick<PublicStatisticsData, 'players'> | null,
  limit = MAX_TOP_SCORERS,
): PublicPlayerStatsRow[] {
  if (!stats) {
    return [];
  }

  return [...stats.players]
    .filter((player) => player.goals > 0 || player.assists > 0)
    .sort((first, second) => {
      if (second.goals !== first.goals) {
        return second.goals - first.goals;
      }
      if (second.assists !== first.assists) {
        return second.assists - first.assists;
      }
      return first.playerName.localeCompare(second.playerName, 'nl-BE');
    })
    .slice(0, limit);
}
