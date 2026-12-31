import { revalidatePath, revalidateTag } from 'next/cache';
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
} from 'payload';

export const STATISTICS_CACHE_TAG = 'statistics';
export const NEWS_CACHE_TAG = 'news';
export const ALBUMS_CACHE_TAG = 'albums';
export const TEAM_CACHE_TAG = 'team';
export const MATCHES_CACHE_TAG = 'matches';

function revalidateCache(tag: string, path: string): void {
  try {
    revalidateTag(tag, 'max');
    revalidatePath(path, 'layout');
  } catch {
    // Next.js cache stores are unavailable in standalone scripts and Vitest.
  }
}

export const revalidateStatisticsAfterChange: CollectionAfterChangeHook = () =>
  revalidateCache(STATISTICS_CACHE_TAG, '/statistieken');
export const revalidateStatisticsAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateCache(STATISTICS_CACHE_TAG, '/statistieken');
export const revalidateNewsAfterChange: CollectionAfterChangeHook = () =>
  revalidateCache(NEWS_CACHE_TAG, '/nieuws');
export const revalidateNewsAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateCache(NEWS_CACHE_TAG, '/nieuws');
function revalidateAlbumCaches(): void {
  try {
    revalidateTag(ALBUMS_CACHE_TAG, 'max');
    revalidatePath('/fotos', 'layout');
    revalidatePath('/wedstrijden', 'layout');
  } catch {
    // Next.js cache stores are unavailable in standalone scripts and Vitest.
  }
}

export const revalidateAlbumsAfterChange: CollectionAfterChangeHook = () =>
  revalidateAlbumCaches();
export const revalidateAlbumsAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateAlbumCaches();
export const revalidateTeamAfterChange: CollectionAfterChangeHook = () =>
  revalidateCache(TEAM_CACHE_TAG, '/team');
export const revalidateTeamAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateCache(TEAM_CACHE_TAG, '/team');
export const revalidateMatchesAfterChange: CollectionAfterChangeHook = () =>
  revalidateCache(MATCHES_CACHE_TAG, '/wedstrijden');
export const revalidateMatchesAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateCache(MATCHES_CACHE_TAG, '/wedstrijden');

function revalidateMediaCaches(): void {
  try {
    revalidateTag(TEAM_CACHE_TAG, { expire: 0 });
    revalidateTag(NEWS_CACHE_TAG, { expire: 0 });
    revalidateTag(ALBUMS_CACHE_TAG, { expire: 0 });
    revalidateTag(MATCHES_CACHE_TAG, { expire: 0 });
    revalidatePath('/team', 'layout');
    revalidatePath('/nieuws', 'layout');
    revalidatePath('/fotos', 'layout');
    revalidatePath('/wedstrijden', 'layout');
  } catch {
    // Next.js cache stores are unavailable in standalone scripts and Vitest.
  }
}

export const revalidateMediaAfterChange: CollectionAfterChangeHook = () =>
  revalidateMediaCaches();
export const revalidateMediaAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateMediaCaches();
