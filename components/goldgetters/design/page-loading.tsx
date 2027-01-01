import { DataTableSkeleton } from '@/components/goldgetters/design/data-table';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersToolbar } from '@/components/goldgetters/layout/toolbar';
import { Skeleton } from '@/components/ui/skeleton';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';

export function PageLoading() {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <div
          role="status"
          aria-label="Pagina laden"
          className="flex flex-col gap-6"
        >
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-64" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        </div>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}

export function TablePageLoading({
  label,
  tableLabel,
}: {
  label: string;
  tableLabel: string;
}) {
  return (
    <GoldgettersStack gap="lg" role="status" aria-label={label}>
      <GoldgettersToolbar>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-9 w-48" />
      </GoldgettersToolbar>
      <GoldgettersStack gap="md">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-52" />
      </GoldgettersStack>
      <DataTableSkeleton label={tableLabel} />
    </GoldgettersStack>
  );
}
