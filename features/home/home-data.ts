import { findPublishedAlbums } from '@/features/albums/data';
import { findPublicMatches } from '@/features/matches/data';
import { findPublicStatistics } from '@/features/statistics/data';
import { findPublicTeamRoster } from '@/features/team/data';
import {
  MAX_ALBUM_PREVIEW,
  MAX_ROSTER_PREVIEW,
  selectLandingMatchState,
  selectTopScorers,
  type HomePageData,
  type LandingMatchFormItem,
  type LandingMatchState,
} from './home-selectors';

export {
  selectLandingMatchState,
  selectTopScorers,
  type HomePageData,
  type LandingMatchFormItem,
  type LandingMatchState,
};

export async function loadHomePageData(): Promise<HomePageData> {
  const [matchesResult, statsResult, rosterResult, albumsResult] =
    await Promise.allSettled([
      findPublicMatches(),
      findPublicStatistics(),
      findPublicTeamRoster(),
      findPublishedAlbums(1),
    ]);

  const matches =
    matchesResult.status === 'fulfilled' ? matchesResult.value : [];
  const stats = statsResult.status === 'fulfilled' ? statsResult.value : null;
  const roster =
    rosterResult.status === 'fulfilled' ? rosterResult.value : null;
  const albumPage =
    albumsResult.status === 'fulfilled' ? albumsResult.value : null;

  return {
    matchState: selectLandingMatchState(matches),
    topScorers: selectTopScorers(stats),
    hero: roster?.hero ?? null,
    corePlayers: (roster?.corePlayers ?? []).slice(0, MAX_ROSTER_PREVIEW),
    albums: (albumPage?.albums ?? []).slice(0, MAX_ALBUM_PREVIEW),
  };
}
