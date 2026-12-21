import { revalidatePath, revalidateTag } from 'next/cache';
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
} from 'payload';

export const STATISTICS_CACHE_TAG = 'statistics';
export const NEWS_CACHE_TAG = 'news';
export const ALBUMS_CACHE_TAG = 'albums';

function revalidateCache(tag: string, path: string): void {
  try {
    revalidateTag(tag, 'max');
    revalidatePath(path, 'layout');
  } catch {
    // Next.js cache stores are unavailable in standalone scripts and Vitest.
  }
}

function revalidateNewsCache(): void {
  revalidateCache(NEWS_CACHE_TAG, '/nieuws');
}

export const revalidateStatisticsAfterChange: CollectionAfterChangeHook = () =>
  revalidateCache(STATISTICS_CACHE_TAG, '/statistieken');
export const revalidateStatisticsAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateCache(STATISTICS_CACHE_TAG, '/statistieken');
export const revalidateNewsAfterChange: CollectionAfterChangeHook = () =>
  revalidateNewsCache();
export const revalidateNewsAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateNewsCache();
export const revalidateAlbumsAfterChange: CollectionAfterChangeHook = () =>
  revalidateCache(ALBUMS_CACHE_TAG, '/fotos');
export const revalidateAlbumsAfterDelete: CollectionAfterDeleteHook = () =>
  revalidateCache(ALBUMS_CACHE_TAG, '/fotos');
