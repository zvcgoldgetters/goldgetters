import { LoadingStatus } from '@/components/goldgetters/design/loading-status';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';

export function PageLoading() {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <LoadingStatus>Laden...</LoadingStatus>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
