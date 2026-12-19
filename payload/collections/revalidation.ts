import { revalidatePath, revalidateTag } from 'next/cache';
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
} from 'payload';

export const STATISTICS_CACHE_TAG = 'statistics';
export const NEWS_CACHE_TAG = 'news';

function revalidateStatisticsCache(): void {
  try {
    revalidateTag(STATISTICS_CACHE_TAG, 'max');
    revalidatePath('/statistieken', 'layout');
  } catch {
    // Next.js cache stores are unavailable in standalone scripts and Vitest.
  }
}

function revalidateNewsCache(): void {
  try {
    revalidateTag(NEWS_CACHE_TAG, 'max');
    revalidatePath('/nieuws', 'layout');
  } catch {
    // Next.js cache stores are unavailable in standalone scripts and Vitest.
  }
}

export const revalidateStatisticsAfterChange: CollectionAfterChangeHook =
  () => {
    revalidateStatisticsCache();
  };

export const revalidateStatisticsAfterDelete: CollectionAfterDeleteHook =
  () => {
    revalidateStatisticsCache();
  };

export const revalidateNewsAfterChange: CollectionAfterChangeHook = () => {
  revalidateNewsCache();
};

export const revalidateNewsAfterDelete: CollectionAfterDeleteHook = () => {
  revalidateNewsCache();
};
