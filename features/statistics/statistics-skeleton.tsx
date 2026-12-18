import { DataTableSkeleton } from '@/components/goldgetters/design/data-table';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersToolbar } from '@/components/goldgetters/layout/toolbar';
import { Skeleton } from '@/components/ui/skeleton';

export function StatisticsLoadingSkeleton() {
  return (
    <GoldgettersStack gap="lg" role="status" aria-label="Statistieken laden">
      <GoldgettersToolbar>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-9 w-48" />
      </GoldgettersToolbar>
      <GoldgettersStack gap="md">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-52" />
      </GoldgettersStack>
      <DataTableSkeleton label="Topschutters laden" />
    </GoldgettersStack>
  );
}
