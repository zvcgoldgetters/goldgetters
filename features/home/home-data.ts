import { findPublishedAlbums } from '@/features/albums/data';
import { findPublicMatches } from '@/features/matches/data';
import { listPublishedNews } from '@/features/news/list-data';
import { findPublicStatistics } from '@/features/statistics/data';
import { findPublicTeamRoster } from '@/features/team/data';
import {
  MAX_ALBUM_PREVIEW,
  MAX_NEWS_PREVIEW,
  selectLandingMatchState,
  selectTopScorers,
  type HomeClubTotals,
  type HomePageData,
  type LandingMatchFormItem,
  type LandingMatchState,
} from './home-selectors';

export {
  selectLandingMatchState,
  selectTopScorers,
  type HomeClubTotals,
  type HomePageData,
  type LandingMatchFormItem,
  type LandingMatchState,
};

export async function loadHomePageData(): Promise<HomePageData> {
  const [
    matchesResult,
    statsResult,
    allTimeStatsResult,
    rosterResult,
    newsResult,
    albumsResult,
  ] = await Promise.allSettled([
    findPublicMatches(),
    findPublicStatistics(),
    findPublicStatistics('all'),
    findPublicTeamRoster(),
    listPublishedNews(1),
    findPublishedAlbums(1),
  ]);

  const results = [
    ['matches', matchesResult],
    ['stats', statsResult],
    ['allTimeStats', allTimeStatsResult],
    ['roster', rosterResult],
    ['news', newsResult],
    ['albums', albumsResult],
  ] as const;

  results.forEach(([key, result]) => {
    if (result.status === 'rejected') {
      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : 'unknown error';
      console.error(`Failed to load home page section: ${key}`, reason);
    }
  });

  const matches =
    matchesResult.status === 'fulfilled' ? matchesResult.value : [];
  const stats = statsResult.status === 'fulfilled' ? statsResult.value : null;
  const allTimeStats =
    allTimeStatsResult.status === 'fulfilled' ? allTimeStatsResult.value : null;
  const roster =
    rosterResult.status === 'fulfilled' ? rosterResult.value : null;
  const newsPage = newsResult.status === 'fulfilled' ? newsResult.value : null;
  const albumPage =
    albumsResult.status === 'fulfilled' ? albumsResult.value : null;

  const clubTotals: HomeClubTotals | null =
    allTimeStats && allTimeStats.matchCount > 0
      ? {
          matchCount: allTimeStats.matchCount,
          totalGoalsFor: allTimeStats.team.totalGoalsFor,
        }
      : null;

  return {
    matchState: selectLandingMatchState(matches),
    topScorers: selectTopScorers(stats),
    clubTotals,
    hero: roster?.hero ?? null,
    corePlayers: roster?.corePlayers ?? [],
    news: (newsPage?.articles ?? []).slice(0, MAX_NEWS_PREVIEW),
    albums: (albumPage?.albums ?? []).slice(0, MAX_ALBUM_PREVIEW),
  };
}
