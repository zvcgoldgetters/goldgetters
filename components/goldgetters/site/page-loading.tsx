import { BodyText } from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';

export function PageLoading() {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <BodyText size="base" tone="muted" role="status">
          Laden...
        </BodyText>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
