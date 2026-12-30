import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { Skeleton } from '@/components/ui/skeleton';

export function TeamRosterSkeleton() {
  return (
    <GoldgettersStack role="status" aria-label="Ploeg laden" gap="lg">
      <span className="sr-only">Ploeg laden</span>
      <Skeleton className="h-9 w-64" />
      <GoldgettersGrid columns="three" gap="md">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </GoldgettersGrid>
    </GoldgettersStack>
  );
}
