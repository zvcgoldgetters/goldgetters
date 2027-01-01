'use client';

import { AssistNetworkDisplay } from '@/components/goldgetters/design/assist-network';
import type { PublicAssistPairRow, PublicPlayerStatsRow } from './data';

export function AssistNetworkSection({
  pairs,
  players,
  emptyMessage,
}: {
  pairs: readonly PublicAssistPairRow[];
  players: readonly Pick<PublicPlayerStatsRow, 'playerId' | 'playerName'>[];
  emptyMessage: string;
}) {
  return (
    <AssistNetworkDisplay
      pairs={pairs}
      players={players.map((player) => ({
        id: String(player.playerId),
        name: player.playerName,
      }))}
      emptyMessage={emptyMessage}
    />
  );
}
