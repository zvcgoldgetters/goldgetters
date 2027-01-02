'use client';

import { useId, useState } from 'react';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  MATRIX_HEAT_CLASSES,
  MatrixColGroup,
  MatrixColumnHead,
  MatrixCornerHead,
  MatrixHeatCell,
  MatrixRow,
  MatrixRowHead,
  MatrixScrollRegion,
  MatrixTable,
} from '@/components/goldgetters/design/data-table';
import {
  FilterTabPanel,
  FilterTabs,
  getFilterTabId,
} from '@/components/goldgetters/design/filter-tabs';
import {
  AvatarCircle,
  DecorativeText,
  ProfileLink,
  ProfileLinkLabel,
  RankedCard,
  RankedCardGrid,
  RankedCardHeader,
  RankedCardMeta,
  RankedCardPairRow,
  RankedCardValue,
  RankedMetaBadge,
  RankedPairConnector,
  RankLabelBadge,
  ScreenReaderOnly,
  SplitRatioBar,
  SubsectionHeader,
  SubsectionHeading,
} from '@/components/goldgetters/design/ranked-pair';
import { BodyText } from '@/components/goldgetters/design/typography';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { TableBody, TableHeader } from '@/components/ui/table';
import {
  buildAssistMatrixModel,
  buildReciprocalDuos,
  getMatrixHeatIntensity,
  getShortDisplayName,
  getSplitPercentages,
  type AssistMatrixPlayer,
  type RankedReciprocalDuo,
} from '@/lib/assist-pairs';
import { getInitials } from '@/lib/text-formatting';
import type { PublicAssistPairRow, PublicPlayerStatsRow } from './data';

const MATRIX_ROW_HEADER_WIDTH_REM = 9;
const MATRIX_DATA_COLUMN_WIDTH_REM = 3;
const DEFAULT_DUO_LIMIT = 10;
const PODIUM_COUNT = 3;

type AssistView = 'duos' | 'matrix';

function getCellValueLabel(count: number, isUnassistedGoal: boolean): string {
  if (isUnassistedGoal) {
    return count === 1 ? 'goal zonder assist' : 'goals zonder assist';
  }
  return count === 1 ? 'assist' : 'assists';
}

function PlayerLink({
  id,
  player,
  compact = false,
  variant = 'matrix',
  highlight = false,
}: {
  id: string;
  player: AssistMatrixPlayer;
  compact?: boolean;
  variant?: 'matrix' | 'duo';
  highlight?: boolean;
}) {
  const isDuo = variant === 'duo';
  const size = isDuo ? 'md' : 'sm';
  const fallback = isDuo ? getInitials(player.name) : player.name.slice(0, 1);

  return (
    <ProfileLink
      href={`/team/${id}`}
      title={player.name}
      ariaLabel={`Speler ${player.name}`}
      vertical={compact}
      size={size}
    >
      <AvatarCircle
        image={player.photo}
        fallback={fallback}
        size={size}
        highlight={highlight}
      />
      <ProfileLinkLabel vertical={compact} size={size}>
        {isDuo ? getShortDisplayName(player.name) : player.name}
      </ProfileLinkLabel>
    </ProfileLink>
  );
}

function AssistMatrix({
  pairs,
  players,
}: {
  pairs: readonly PublicAssistPairRow[];
  players: readonly { id: string; name: string }[];
}) {
  const { sortedPlayers, counts, maxCount } = buildAssistMatrixModel(
    pairs,
    players,
  );
  const minWidthRem =
    MATRIX_ROW_HEADER_WIDTH_REM +
    sortedPlayers.length * MATRIX_DATA_COLUMN_WIDTH_REM;

  return (
    <GoldgettersStack gap="sm">
      <SubsectionHeading>Assistmatrix</SubsectionHeading>
      <BodyText size="detail" tone="muted">
        Aangever staat op de rij; doelpuntenmaker staat op de kolom. Een cel op
        de diagonaal (omrand) telt goals zonder assist. Elke cel toont het
        exacte aantal.
      </BodyText>
      <MatrixScrollRegion
        label="Assistmatrix, horizontaal scrollbaar"
        minWidthRem={minWidthRem}
      >
        <MatrixTable ariaLabel="Assistmatrix: aangever per doelpuntenmaker">
          <MatrixColGroup columnKeys={sortedPlayers.map(([id]) => id)} />
          <TableHeader>
            <MatrixRow>
              <MatrixCornerHead>Aangever ↓</MatrixCornerHead>
              {sortedPlayers.map(([id, player]) => (
                <MatrixColumnHead key={id}>
                  <PlayerLink id={id} player={player} compact />
                </MatrixColumnHead>
              ))}
            </MatrixRow>
          </TableHeader>
          <TableBody>
            {sortedPlayers.map(([passerId, passer]) => (
              <MatrixRow key={passerId}>
                <MatrixRowHead>
                  <PlayerLink id={passerId} player={passer} />
                </MatrixRowHead>
                {sortedPlayers.map(([scorerId, scorer]) => {
                  const count = counts.get(`${passerId}->${scorerId}`) ?? 0;
                  const isUnassistedGoal = passerId === scorerId;
                  const intensity = getMatrixHeatIntensity(
                    count,
                    maxCount,
                    MATRIX_HEAT_CLASSES.length,
                  );
                  return (
                    <MatrixHeatCell
                      key={scorerId}
                      intensity={intensity}
                      outlined={isUnassistedGoal}
                    >
                      <ScreenReaderOnly>
                        {passer.name} naar {scorer.name}: {count}{' '}
                        {getCellValueLabel(count, isUnassistedGoal)}
                      </ScreenReaderOnly>
                      <DecorativeText>{count}</DecorativeText>
                    </MatrixHeatCell>
                  );
                })}
              </MatrixRow>
            ))}
          </TableBody>
        </MatrixTable>
      </MatrixScrollRegion>
    </GoldgettersStack>
  );
}

function DuoCard({
  duo,
  podium = false,
}: {
  duo: RankedReciprocalDuo;
  podium?: boolean;
}) {
  const isFirst = duo.rank === 1;
  const firstShort = getShortDisplayName(duo.firstName);
  const secondShort = getShortDisplayName(duo.secondName);
  const { firstPercent, secondPercent } = getSplitPercentages(
    duo.firstToSecond,
    duo.secondToFirst,
  );
  const rankLabel = duo.isTied
    ? `Gedeelde rang ${duo.rank}`
    : `Rang ${duo.rank}`;
  const rankText = duo.isTied ? `=${duo.rank}` : `${duo.rank}.`;

  return (
    <RankedCard rank={duo.rank} emphasized={podium}>
      <RankedCardHeader>
        <RankedCardMeta>
          <RankLabelBadge
            rank={duo.rank}
            ariaLabel={rankLabel}
            text={rankText}
            emphasized={podium}
          />
          {duo.sharePercent > 0 ? (
            <RankedMetaBadge>{duo.sharePercent}% van assists</RankedMetaBadge>
          ) : null}
        </RankedCardMeta>
        <RankedCardValue emphasized={podium}>{duo.total}</RankedCardValue>
      </RankedCardHeader>

      <RankedCardPairRow>
        <PlayerLink
          id={duo.firstId}
          player={{ name: duo.firstName, photo: duo.firstPhoto }}
          variant="duo"
          highlight={isFirst}
        />
        <RankedPairConnector />
        <PlayerLink
          id={duo.secondId}
          player={{ name: duo.secondName, photo: duo.secondPhoto }}
          variant="duo"
          highlight={isFirst}
        />
      </RankedCardPairRow>

      <SplitRatioBar
        primaryPercent={firstPercent}
        secondaryPercent={secondPercent}
        primaryLabel={`${firstShort}→${secondShort} ${duo.firstToSecond}`}
        secondaryLabel={`${secondShort}→${firstShort} ${duo.secondToFirst}`}
        primaryMuted={duo.firstToSecond === 0}
        secondaryMuted={duo.secondToFirst === 0}
        srSummary={`${duo.firstName} naar ${duo.secondName}: ${duo.firstToSecond} ${getCellValueLabel(duo.firstToSecond, false)}, ${duo.secondName} naar ${duo.firstName}: ${duo.secondToFirst} ${getCellValueLabel(duo.secondToFirst, false)}`}
      />
    </RankedCard>
  );
}

function ReciprocalDuoList({
  pairs,
}: {
  pairs: readonly PublicAssistPairRow[];
}) {
  const [showAll, setShowAll] = useState(false);
  const duos = buildReciprocalDuos(pairs);
  if (duos.length === 0) {
    return null;
  }

  const hasMore = duos.length > DEFAULT_DUO_LIMIT;
  const visibleDuos = showAll ? duos : duos.slice(0, DEFAULT_DUO_LIMIT);
  const podiumDuos = visibleDuos.slice(0, PODIUM_COUNT);
  const remainingDuos = visibleDuos.slice(PODIUM_COUNT);

  return (
    <GoldgettersStack gap="md">
      <SubsectionHeader>
        <SubsectionHeading>Duo&apos;s samengeteld</SubsectionHeading>
        <BodyText size="detail" tone="muted">
          Beide assist-richtingen samengeteld; goals zonder assist staan in het
          tabblad Assistmatrix.
        </BodyText>
      </SubsectionHeader>

      <RankedCardGrid
        ariaLabel="Top duo's met samengetelde assists"
        layout="podium"
      >
        {podiumDuos.map((duo) => (
          <DuoCard key={duo.key} duo={duo} podium />
        ))}
      </RankedCardGrid>

      {remainingDuos.length > 0 ? (
        <RankedCardGrid
          ariaLabel="Overige duo's met samengetelde assists"
          layout="pair"
          start={PODIUM_COUNT + 1}
        >
          {remainingDuos.map((duo) => (
            <DuoCard key={duo.key} duo={duo} />
          ))}
        </RankedCardGrid>
      ) : null}

      {hasMore ? (
        <div>
          <GoldgettersButton
            type="button"
            tone="secondary"
            aria-expanded={showAll}
            onClick={() => setShowAll((current) => !current)}
          >
            {showAll
              ? `Toon top ${DEFAULT_DUO_LIMIT}`
              : `Toon alle ${duos.length}`}
          </GoldgettersButton>
        </div>
      ) : null}
    </GoldgettersStack>
  );
}

export function AssistNetworkSection({
  pairs,
  players,
  emptyMessage,
}: {
  pairs: readonly PublicAssistPairRow[];
  players: readonly Pick<PublicPlayerStatsRow, 'playerId' | 'playerName'>[];
  emptyMessage: string;
}) {
  const [view, setView] = useState<AssistView>('duos');
  const idPrefix = useId();
  const normalizedPlayers = players.map((player) => ({
    id: String(player.playerId),
    name: player.playerName,
  }));

  if (pairs.length === 0) {
    return (
      <BodyText size="base" tone="muted">
        {emptyMessage}
      </BodyText>
    );
  }

  const duos = buildReciprocalDuos(pairs);
  const hasDuos = duos.length > 0;
  const activeView: AssistView = hasDuos ? view : 'matrix';
  const duosPanelId = `${idPrefix}-panel-duos`;
  const matrixPanelId = `${idPrefix}-panel-matrix`;

  if (!hasDuos) {
    return (
      <GoldgettersStack gap="lg">
        <AssistMatrix pairs={pairs} players={normalizedPlayers} />
      </GoldgettersStack>
    );
  }

  return (
    <GoldgettersStack gap="lg">
      <FilterTabs
        ariaLabel="Weergave voor assists"
        getPanelId={(tab) => (tab === 'duos' ? duosPanelId : matrixPanelId)}
        idPrefix={idPrefix}
        onValueChange={setView}
        options={[
          { value: 'duos', label: "Duo's" },
          { value: 'matrix', label: 'Assistmatrix' },
        ]}
        value={activeView}
      />

      {activeView === 'duos' ? (
        <FilterTabPanel
          id={duosPanelId}
          labelledBy={getFilterTabId(idPrefix, 'duos')}
        >
          <ReciprocalDuoList pairs={pairs} />
        </FilterTabPanel>
      ) : (
        <FilterTabPanel
          id={matrixPanelId}
          labelledBy={getFilterTabId(idPrefix, 'matrix')}
        >
          <AssistMatrix pairs={pairs} players={normalizedPlayers} />
        </FilterTabPanel>
      )}
    </GoldgettersStack>
  );
}
