import { revalidatePath, revalidateTag } from 'next/cache';
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
} from 'payload';

export const STATISTICS_CACHE_TAG = 'statistics';

function revalidateStatisticsCache(): void {
  try {
    revalidateTag(STATISTICS_CACHE_TAG, 'max');
    revalidatePath('/statistieken', 'layout');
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
