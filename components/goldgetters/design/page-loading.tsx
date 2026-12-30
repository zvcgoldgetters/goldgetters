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
