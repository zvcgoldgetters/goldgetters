import type { PublicAlbumSummary } from '@/features/albums/data';
import type { PublicMatchSummary } from '@/features/matches/data';
import {
  computeOutcome,
  isTrainingOrPlaceholder,
} from '@/features/matches/matches-list-utils';
import type {
  PublicPlayerStatsRow,
  PublicStatisticsData,
} from '@/features/statistics/data';
import type { PublicTeamPlayer, TeamHeroData } from '@/features/team/data';

export const MAX_RECENT_FORM_ITEMS = 5;
export const MAX_TOP_SCORERS = 3;
export const MAX_ROSTER_PREVIEW = 4;
export const MAX_ALBUM_PREVIEW = 3;

export type LandingMatchFormItem = {
  id: string | number;
  outcome: 'W' | 'G' | 'V';
};

export type LandingMatchState = {
  featuredMatch: PublicMatchSummary | null;
  isOffseason: boolean;
  recentForm: LandingMatchFormItem[];
};

export type HomePageData = {
  matchState: LandingMatchState;
  topScorers: PublicPlayerStatsRow[];
  hero: TeamHeroData | null;
  corePlayers: PublicTeamPlayer[];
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
    .filter(
      (match) =>
        match.status === 'played' &&
        match.homeScore !== null &&
        match.awayScore !== null,
    )
    .sort((first, second) => Date.parse(second.date) - Date.parse(first.date));

  const recentForm: LandingMatchFormItem[] = playedMatches.flatMap((match) => {
    const outcome = computeOutcome(match);
    return outcome !== null ? [{ id: match.id, outcome }] : [];
  });

  if (upcomingMatches[0]) {
    return {
      featuredMatch: upcomingMatches[0],
      isOffseason: false,
      recentForm: recentForm.slice(0, MAX_RECENT_FORM_ITEMS),
    };
  }

  return {
    featuredMatch: playedMatches[0] ?? null,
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
