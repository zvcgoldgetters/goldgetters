'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react';
import {
  GoldgettersBadge,
  MatchResultBadge,
} from '@/components/goldgetters/design/badge';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  GoldgettersCard,
  GoldgettersCardContent,
} from '@/components/goldgetters/design/card';
import {
  CompactTableFrame,
  DesktopTableFrame,
  MatchHistoryCell,
  MatchHistoryDate,
  MatchHistoryHead,
  MatchHistoryHeaderRow,
  MatchHistoryResultGroup,
  MatchHistoryRow,
  MatchHistoryScore,
  NumericHeatCell,
} from '@/components/goldgetters/design/data-table';
import {
  FilterTabPanel,
  FilterTabs,
  getFilterTabId,
  type FilterTabOption,
} from '@/components/goldgetters/design/filter-tabs';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  ClickableMatchRow,
  MobileTableFrame,
  PlayerHeroLayout,
  PlayerIdentityPortrait,
  PlayerIdentityRow,
  PlayerInlineLink,
  PlayerChartInset,
  PlayerKpiGrid,
  PlayerKpiItem,
  PlayerMatchTable,
  PlayerMatchTableColumns,
  PlayerTableScrollRegion,
  StretchedMatchRowLink,
} from '@/components/goldgetters/design/player-detail';
import { ShirtNumberBadge } from '@/components/goldgetters/design/shirt-number-badge';
import {
  BackLink,
  BodyText,
  DisplayTitle,
  MonoText,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import {
  GoldgettersCenteredRow,
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
} from '@/components/ui/table';
import { formatDate } from '@/lib/date-formatting';
import {
  buildTopThreeMedalMap,
  computeRatio,
  formatPerMatchAverage,
  getMedalForValue,
} from '@/lib/statistics-presentation';
import type {
  PublicDetailPlayerStatus,
  PublicPlayerDetailData,
} from './player-data';
import {
  MIN_ASSIST_CHEMISTRY_TOTAL,
  PlayerAssistButterflyChart,
  PlayerGoalTimingChart,
  PlayerRatioDonut,
  PlayerSeasonTrendChart,
  type AssistChartMode,
  type SeasonChartMode,
} from './player-charts';
import {
  getMatchTeamGoalSharePct,
  type PlayerCategoryStats,
  type PlayerStatCategory,
} from '@/lib/player-stats';

const STATUS_LABELS: Record<PublicDetailPlayerStatus, string> = {
  active: 'Kern',
  reserve: 'Aansluitende kern',
  historical: 'Oud-speler',
  inactive: 'Inactief',
};

const POSITION_LABELS = {
  goalkeeper: 'Doelman',
  outfield: 'Veldspeler',
} as const;

const ROLE_LABELS = {
  captain: 'Kapitein',
  chairman: 'Voorzitter',
  secretary: 'Secretaris',
  webmaster: 'Webmaster',
  player: 'Speler',
} as const;

const INITIAL_SEASONS_SHOWN = 6;
const INITIAL_MATCHES_SHOWN = 10;
const SPARSE_GOAL_TIMING_SAMPLE_SIZE = 5;

const CATEGORY_OPTIONS: FilterTabOption<PlayerStatCategory>[] = [
  { value: 'competition', label: 'Competitie' },
  { value: 'friendly', label: 'Vriendschappelijk' },
];

const SEASON_CHART_MODE_OPTIONS: FilterTabOption<SeasonChartMode>[] = [
  { value: 'total', label: 'Totaal' },
  { value: 'perMatch', label: 'Per wed.' },
  { value: 'teamShare', label: '% team' },
];

const ASSIST_CHART_MODE_OPTIONS: FilterTabOption<AssistChartMode>[] = [
  { value: 'count', label: 'Aantal' },
  { value: 'percent', label: '%' },
];

function PlayerHero({
  data,
  stats,
}: {
  data: PublicPlayerDetailData;
  stats: PlayerCategoryStats;
}) {
  const { player } = data;
  const roleLabel =
    player.clubRole && player.clubRole !== 'player'
      ? ROLE_LABELS[player.clubRole]
      : null;
  const positionLabel = player.position
    ? POSITION_LABELS[player.position]
    : null;

  return (
    <GoldgettersCard variant="warm">
      <GoldgettersCardContent>
        <GoldgettersStack gap="lg">
          <PlayerHeroLayout>
            <PlayerIdentityRow>
              <PlayerIdentityPortrait>
                <MediaFrame
                  fallbackLabel={player.initials}
                  image={player.photo}
                  preload
                  sizes="128px"
                  variant="portrait"
                />
              </PlayerIdentityPortrait>
              <GoldgettersStack gap="sm">
                <GoldgettersToolbarGroup>
                  <DisplayTitle asChild size="intro">
                    <h1>{player.name}</h1>
                  </DisplayTitle>
                  {player.shirtNumber !== null ? (
                    <ShirtNumberBadge number={player.shirtNumber} />
                  ) : null}
                </GoldgettersToolbarGroup>
                <GoldgettersToolbarGroup>
                  <GoldgettersBadge
                    tone={player.status === 'active' ? 'gold' : 'subtle'}
                  >
                    {STATUS_LABELS[player.status]}
                  </GoldgettersBadge>
                  {roleLabel ? (
                    <GoldgettersBadge tone="gold">{roleLabel}</GoldgettersBadge>
                  ) : null}
                  {positionLabel ? (
                    <BodyText size="detail" tone="muted">
                      {positionLabel}
                    </BodyText>
                  ) : null}
                  {player.joinedYear !== null ? (
                    <BodyText size="detail" tone="muted">
                      Lid sinds {player.joinedYear}
                    </BodyText>
                  ) : null}
                </GoldgettersToolbarGroup>
              </GoldgettersStack>
            </PlayerIdentityRow>

            <PlayerRatioDonut
              goals={stats.totals.goals}
              assists={stats.totals.assists}
            />
          </PlayerHeroLayout>

          <PlayerKpiGrid>
            <PlayerKpiItem label="Wedstrijden" value={stats.totals.matches} />
            <PlayerKpiItem
              label="Doelpunten"
              value={stats.totals.goals}
              sublabel={`${stats.totals.goalsPerMatch.toFixed(2)} / wedstr.`}
            />
            <PlayerKpiItem
              label="Assists"
              value={stats.totals.assists}
              sublabel={`${stats.totals.assistsPerMatch.toFixed(2)} / wedstr.`}
            />
            <PlayerKpiItem
              label="Balans (W/G/V)"
              value={`${stats.totals.wins}/${stats.totals.draws}/${stats.totals.losses}`}
              compact
            />
            <PlayerKpiItem
              label="Gele kaarten"
              value={stats.totals.yellowCards}
            />
            <PlayerKpiItem label="Rode kaarten" value={stats.totals.redCards} />
          </PlayerKpiGrid>
        </GoldgettersStack>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}

function SeasonsSection({ stats }: { stats: PlayerCategoryStats }) {
  const [showAllSeasons, setShowAllSeasons] = useState(false);
  const [chartMode, setChartMode] = useState<SeasonChartMode>('total');
  const seasonFilterIdPrefix = useId();
  const seasonPanelId = `${seasonFilterIdPrefix}-panel`;

  if (stats.seasons.length === 0) {
    return null;
  }

  const hasHiddenSeasons = stats.seasons.length > INITIAL_SEASONS_SHOWN;
  const visibleSeasons = showAllSeasons
    ? stats.seasons
    : stats.seasons.slice(0, INITIAL_SEASONS_SHOWN);

  const maxMatches = Math.max(
    0,
    ...stats.seasons.map((season) => season.matches),
  );
  const maxGoals = Math.max(0, ...stats.seasons.map((season) => season.goals));
  const maxAssists = Math.max(
    0,
    ...stats.seasons.map((season) => season.assists),
  );
  const maxGoalsPerMatch = Math.max(
    0,
    ...stats.seasons.map((season) => season.goalsPerMatch),
  );
  const maxAssistsPerMatch = Math.max(
    0,
    ...stats.seasons.map((season) => season.assistsPerMatch),
  );
  const maxTeamGoalShare = Math.max(
    0,
    ...stats.seasons.map((season) => season.teamGoalSharePct ?? 0),
  );
  const maxTeamAssistShare = Math.max(
    0,
    ...stats.seasons.map((season) => season.teamAssistSharePct ?? 0),
  );
  const maxYellowCards = Math.max(
    0,
    ...stats.seasons.map((season) => season.yellowCards),
  );
  const maxRedCards = Math.max(
    0,
    ...stats.seasons.map((season) => season.redCards),
  );

  const goalsMedals = buildTopThreeMedalMap(
    stats.seasons.map((season) => season.goals),
  );
  const assistsMedals = buildTopThreeMedalMap(
    stats.seasons.map((season) => season.assists),
  );
  const teamGoalShareMedals = buildTopThreeMedalMap(
    stats.seasons.map((season) => season.teamGoalSharePct ?? 0),
  );
  const teamAssistShareMedals = buildTopThreeMedalMap(
    stats.seasons.map((season) => season.teamAssistSharePct ?? 0),
  );

  return (
    <section aria-labelledby="player-seasons-heading">
      <GoldgettersStack gap="md">
        <GoldgettersToolbar>
          <DisplayTitle asChild size="panel">
            <h2 id="player-seasons-heading">Seizoensstatistieken</h2>
          </DisplayTitle>
          <FilterTabs
            ariaLabel="Weergave seizoensgrafiek"
            idPrefix={seasonFilterIdPrefix}
            onValueChange={setChartMode}
            options={SEASON_CHART_MODE_OPTIONS}
            panelId={seasonPanelId}
            value={chartMode}
          />
        </GoldgettersToolbar>

        <Collapsible open={showAllSeasons} onOpenChange={setShowAllSeasons}>
          <GoldgettersCard variant="default" density="compact">
            <GoldgettersCardContent spacing="compact">
              <GoldgettersStack gap="lg">
                <PlayerChartInset>
                  <FilterTabPanel
                    focusable
                    id={seasonPanelId}
                    labelledBy={getFilterTabId(seasonFilterIdPrefix, chartMode)}
                  >
                    <PlayerSeasonTrendChart
                      seasons={stats.seasons}
                      mode={chartMode}
                    />
                  </FilterTabPanel>
                </PlayerChartInset>

                <CompactTableFrame>
                  <PlayerTableScrollRegion label="Seizoensstatistieken">
                    <Table>
                      <TableHeader>
                        <MatchHistoryHeaderRow>
                          <MatchHistoryHead>Seizoen</MatchHistoryHead>
                          <MatchHistoryHead align="right">
                            Wed.
                          </MatchHistoryHead>
                          <MatchHistoryHead align="right">D</MatchHistoryHead>
                          <MatchHistoryHead align="right">A</MatchHistoryHead>
                          <MatchHistoryHead align="right">D/W</MatchHistoryHead>
                          <MatchHistoryHead align="right">A/W</MatchHistoryHead>
                          <MatchHistoryHead align="right">
                            % team D
                          </MatchHistoryHead>
                          <MatchHistoryHead align="right">
                            % team A
                          </MatchHistoryHead>
                          <MatchHistoryHead align="right">GK</MatchHistoryHead>
                          <MatchHistoryHead align="right">RK</MatchHistoryHead>
                        </MatchHistoryHeaderRow>
                      </TableHeader>
                      <TableBody>
                        {visibleSeasons.map((season) => {
                          const goalSharePct = season.teamGoalSharePct;
                          const assistSharePct = season.teamAssistSharePct;
                          const goalShareTooltip =
                            season.teamGoalsPlayed > 0
                              ? `${season.goals} van ${season.teamGoalsPlayed} teamgoals`
                              : undefined;
                          const assistShareTooltip =
                            season.teamGoalsPlayed > 0
                              ? `${season.assists} van ${season.teamGoalsPlayed} teamgoals`
                              : undefined;

                          return (
                            <MatchHistoryRow key={season.seasonId}>
                              <MatchHistoryCell>
                                <BodyText size="detail">
                                  {season.seasonName}
                                </BodyText>
                              </MatchHistoryCell>
                              <NumericHeatCell
                                ratio={computeRatio(season.matches, maxMatches)}
                                isZero={season.matches === 0}
                              >
                                {season.matches}
                              </NumericHeatCell>
                              <NumericHeatCell
                                ratio={computeRatio(season.goals, maxGoals)}
                                isZero={season.goals === 0}
                                medal={getMedalForValue(
                                  season.goals,
                                  goalsMedals,
                                )}
                              >
                                {season.goals}
                              </NumericHeatCell>
                              <NumericHeatCell
                                ratio={computeRatio(season.assists, maxAssists)}
                                isZero={season.assists === 0}
                                medal={getMedalForValue(
                                  season.assists,
                                  assistsMedals,
                                )}
                              >
                                {season.assists}
                              </NumericHeatCell>
                              <NumericHeatCell
                                ratio={computeRatio(
                                  season.goalsPerMatch,
                                  maxGoalsPerMatch,
                                )}
                                isZero={
                                  season.matches === 0 || season.goals === 0
                                }
                              >
                                {formatPerMatchAverage(
                                  season.goals,
                                  season.matches,
                                )}
                              </NumericHeatCell>
                              <NumericHeatCell
                                ratio={computeRatio(
                                  season.assistsPerMatch,
                                  maxAssistsPerMatch,
                                )}
                                isZero={
                                  season.matches === 0 || season.assists === 0
                                }
                              >
                                {formatPerMatchAverage(
                                  season.assists,
                                  season.matches,
                                )}
                              </NumericHeatCell>
                              <NumericHeatCell
                                title={goalShareTooltip}
                                ratio={
                                  goalSharePct !== null
                                    ? computeRatio(
                                        goalSharePct,
                                        maxTeamGoalShare,
                                      )
                                    : undefined
                                }
                                isZero={
                                  goalSharePct === null || goalSharePct === 0
                                }
                                medal={
                                  goalSharePct !== null
                                    ? getMedalForValue(
                                        goalSharePct,
                                        teamGoalShareMedals,
                                      )
                                    : undefined
                                }
                              >
                                {goalSharePct !== null
                                  ? `${goalSharePct}%`
                                  : '—'}
                              </NumericHeatCell>
                              <NumericHeatCell
                                title={assistShareTooltip}
                                ratio={
                                  assistSharePct !== null
                                    ? computeRatio(
                                        assistSharePct,
                                        maxTeamAssistShare,
                                      )
                                    : undefined
                                }
                                isZero={
                                  assistSharePct === null ||
                                  assistSharePct === 0
                                }
                                medal={
                                  assistSharePct !== null
                                    ? getMedalForValue(
                                        assistSharePct,
                                        teamAssistShareMedals,
                                      )
                                    : undefined
                                }
                              >
                                {assistSharePct !== null
                                  ? `${assistSharePct}%`
                                  : '—'}
                              </NumericHeatCell>
                              <NumericHeatCell
                                ratio={computeRatio(
                                  season.yellowCards,
                                  maxYellowCards,
                                )}
                                tone="negative"
                                isZero={season.yellowCards === 0}
                              >
                                {season.yellowCards}
                              </NumericHeatCell>
                              <NumericHeatCell
                                ratio={computeRatio(
                                  season.redCards,
                                  maxRedCards,
                                )}
                                tone="negative"
                                isZero={season.redCards === 0}
                              >
                                {season.redCards}
                              </NumericHeatCell>
                            </MatchHistoryRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </PlayerTableScrollRegion>
                </CompactTableFrame>
              </GoldgettersStack>
            </GoldgettersCardContent>
          </GoldgettersCard>
          {hasHiddenSeasons ? (
            <GoldgettersCenteredRow>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm">
                  {showAllSeasons ? (
                    <>
                      Toon minder seizoenen
                      <ChevronUp size={16} aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      Toon eerdere seizoenen (
                      {stats.seasons.length - INITIAL_SEASONS_SHOWN})
                      <ChevronDown size={16} aria-hidden="true" />
                    </>
                  )}
                </Button>
              </CollapsibleTrigger>
            </GoldgettersCenteredRow>
          ) : null}
        </Collapsible>
      </GoldgettersStack>
    </section>
  );
}

function AssistPartnersSection({ stats }: { stats: PlayerCategoryStats }) {
  const [showFullTable, setShowFullTable] = useState(false);
  const [chartMode, setChartMode] = useState<AssistChartMode>('count');
  const assistFilterIdPrefix = useId();
  const assistPanelId = `${assistFilterIdPrefix}-panel`;

  if (stats.assistPartners.length === 0) {
    return null;
  }

  const maxAssistedBy = Math.max(
    0,
    ...stats.assistPartners.map((partner) => partner.assistedBy),
  );
  const maxAssistsGiven = Math.max(
    0,
    ...stats.assistPartners.map((partner) => partner.assistsGiven),
  );
  const maxTotal = Math.max(
    0,
    ...stats.assistPartners.map((partner) => partner.total),
  );
  const maxAssistedByPct = Math.max(
    0,
    ...stats.assistPartners.map((partner) => partner.assistedByPct),
  );
  const maxAssistsGivenPct = Math.max(
    0,
    ...stats.assistPartners.map((partner) => partner.assistsGivenPct),
  );

  const isPercentMode = chartMode === 'percent';

  return (
    <section aria-labelledby="player-assists-heading">
      <GoldgettersStack gap="md">
        <GoldgettersToolbar>
          <DisplayTitle asChild size="panel">
            <h2 id="player-assists-heading">Assist van / Assist aan</h2>
          </DisplayTitle>
          <GoldgettersToolbarGroup>
            <FilterTabs
              ariaLabel="Weergave assistpartners"
              idPrefix={assistFilterIdPrefix}
              onValueChange={setChartMode}
              options={ASSIST_CHART_MODE_OPTIONS}
              panelId={assistPanelId}
              value={chartMode}
            />
            <GoldgettersButton
              type="button"
              tone="secondary"
              size="sm"
              onClick={() => setShowFullTable((current) => !current)}
            >
              {showFullTable
                ? 'Verberg volledige tabel'
                : 'Toon volledige tabel'}
            </GoldgettersButton>
          </GoldgettersToolbarGroup>
        </GoldgettersToolbar>
        <BodyText size="detail" tone="muted">
          {isPercentMode
            ? `Aandeel in elkaars ontvangen assists — links % van mijn assists via partner, rechts % van partners assists via mij (min. ${MIN_ASSIST_CHEMISTRY_TOTAL} assists).`
            : 'Top assistpartners: links ontvangen assists, rechts gegeven assists.'}
        </BodyText>

        <GoldgettersStack gap="lg">
          <FilterTabPanel
            focusable
            id={assistPanelId}
            labelledBy={getFilterTabId(assistFilterIdPrefix, chartMode)}
          >
            <PlayerAssistButterflyChart
              partners={stats.assistPartners}
              mode={chartMode}
            />
          </FilterTabPanel>

          {showFullTable ? (
            <CompactTableFrame>
              <PlayerTableScrollRegion label="Volledige tabel assistpartners">
                <Table>
                  <TableHeader>
                    <MatchHistoryHeaderRow>
                      <TableHead>Medespeler</TableHead>
                      <MatchHistoryHead align="right">
                        Assist van
                      </MatchHistoryHead>
                      <MatchHistoryHead align="right">
                        Assist aan
                      </MatchHistoryHead>
                      <MatchHistoryHead align="right">Totaal</MatchHistoryHead>
                    </MatchHistoryHeaderRow>
                  </TableHeader>
                  <TableBody>
                    {stats.assistPartners.map((partner) => (
                      <MatchHistoryRow key={partner.partnerId}>
                        <TableCell>
                          <PlayerInlineLink href={`/team/${partner.partnerId}`}>
                            {partner.partnerName}
                          </PlayerInlineLink>
                        </TableCell>
                        <NumericHeatCell
                          title={
                            partner.playerReceivedTotal > 0
                              ? `${partner.assistedBy} van ${partner.playerReceivedTotal} ontvangen assists (${partner.assistedByPct}%)`
                              : undefined
                          }
                          ratio={
                            isPercentMode
                              ? computeRatio(
                                  partner.assistedByPct,
                                  maxAssistedByPct,
                                )
                              : computeRatio(partner.assistedBy, maxAssistedBy)
                          }
                          isZero={partner.assistedBy === 0}
                        >
                          {isPercentMode && partner.assistedBy > 0
                            ? `${partner.assistedByPct}% (${partner.assistedBy}/${partner.playerReceivedTotal})`
                            : partner.assistedBy}
                        </NumericHeatCell>
                        <NumericHeatCell
                          title={
                            partner.partnerReceivedTotal > 0
                              ? `${partner.assistsGiven} van ${partner.partnerReceivedTotal} ontvangen assists (${partner.assistsGivenPct}%)`
                              : undefined
                          }
                          ratio={
                            isPercentMode
                              ? computeRatio(
                                  partner.assistsGivenPct,
                                  maxAssistsGivenPct,
                                )
                              : computeRatio(
                                  partner.assistsGiven,
                                  maxAssistsGiven,
                                )
                          }
                          isZero={partner.assistsGiven === 0}
                        >
                          {isPercentMode && partner.assistsGiven > 0
                            ? `${partner.assistsGivenPct}% (${partner.assistsGiven}/${partner.partnerReceivedTotal})`
                            : partner.assistsGiven}
                        </NumericHeatCell>
                        <NumericHeatCell
                          ratio={computeRatio(partner.total, maxTotal)}
                          isZero={partner.total === 0}
                        >
                          {partner.total}
                        </NumericHeatCell>
                      </MatchHistoryRow>
                    ))}
                  </TableBody>
                </Table>
              </PlayerTableScrollRegion>
            </CompactTableFrame>
          ) : null}
        </GoldgettersStack>
      </GoldgettersStack>
    </section>
  );
}

function GoalTimingSection({ stats }: { stats: PlayerCategoryStats }) {
  const goalCount = stats.goalTimingBuckets.reduce(
    (total, bucket) => total + bucket.goals,
    0,
  );
  if (goalCount === 0) {
    return null;
  }

  return (
    <section aria-labelledby="player-goal-timing-heading">
      <GoldgettersStack gap="md">
        <GoldgettersStack gap="sm">
          <DisplayTitle asChild size="panel">
            <h2 id="player-goal-timing-heading">Tijdstip van doelpunten</h2>
          </DisplayTitle>
          <BodyText size="detail" tone="muted">
            Verdeling per 5 minuten, inclusief 55+&apos; voor late doelpunten.
          </BodyText>
          <BodyText size="detail" tone="muted">
            n = {goalCount} doelpunten
            {goalCount < SPARSE_GOAL_TIMING_SAMPLE_SIZE
              ? ' · Kleine steekproef; zie dit als indicatie.'
              : ''}
          </BodyText>
        </GoldgettersStack>

        <GoldgettersCard variant="default" density="compact">
          <GoldgettersCardContent spacing="compact">
            <PlayerChartInset>
              <PlayerGoalTimingChart
                buckets={stats.goalTimingBuckets}
                sampleSize={goalCount}
              />
            </PlayerChartInset>
          </GoldgettersCardContent>
        </GoldgettersCard>
      </GoldgettersStack>
    </section>
  );
}

function PlayerHistoryEmptyState() {
  return (
    <GoldgettersCard variant="default" density="compact">
      <GoldgettersCardContent spacing="compact">
        <GoldgettersStack gap="sm">
          <DisplayTitle asChild size="panel">
            <h2>Geen wedstrijdhistoriek beschikbaar</h2>
          </DisplayTitle>
          <BodyText size="detail" tone="muted">
            Er zijn voor deze speler geen seizoenen, assists of wedstrijden
            geregistreerd.
          </BodyText>
        </GoldgettersStack>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}

function PlayerMatchesSection({ stats }: { stats: PlayerCategoryStats }) {
  const [showAllMatches, setShowAllMatches] = useState(false);

  if (stats.matches.length === 0) {
    return null;
  }

  const hasMore = stats.matches.length > INITIAL_MATCHES_SHOWN;
  const visibleMatches = showAllMatches
    ? stats.matches
    : stats.matches.slice(0, INITIAL_MATCHES_SHOWN);
  const remainingCount = stats.matches.length - INITIAL_MATCHES_SHOWN;

  const maxGoals = Math.max(0, ...stats.matches.map((match) => match.goals));
  const maxAssists = Math.max(
    0,
    ...stats.matches.map((match) => match.assists),
  );
  const maxTotal = Math.max(
    0,
    ...stats.matches.map((match) => match.goals + match.assists),
  );
  const maxTeamGoalShare = Math.max(
    0,
    ...stats.matches.map((match) => getMatchTeamGoalSharePct(match) ?? 0),
  );

  const tables = (
    <>
      <DesktopTableFrame>
        <PlayerTableScrollRegion label="Wedstrijden speler, brede tabel">
          <PlayerMatchTable>
            <PlayerMatchTableColumns />
            <TableHeader>
              <MatchHistoryHeaderRow>
                <MatchHistoryHead>Datum</MatchHistoryHead>
                <MatchHistoryHead>Wedstrijd</MatchHistoryHead>
                <MatchHistoryHead>Competitie</MatchHistoryHead>
                <MatchHistoryHead align="right">D</MatchHistoryHead>
                <MatchHistoryHead align="right">A</MatchHistoryHead>
                <MatchHistoryHead align="right">D+A</MatchHistoryHead>
                <MatchHistoryHead align="right">% teamgoals</MatchHistoryHead>
                <MatchHistoryHead align="right">Uitslag</MatchHistoryHead>
              </MatchHistoryHeaderRow>
            </TableHeader>
            <TableBody>
              {visibleMatches.map((match) => {
                const teamGoalSharePct = getMatchTeamGoalSharePct(match);
                const label = `${match.homeTeamName} – ${match.awayTeamName}`;
                const score =
                  match.homeScore !== null && match.awayScore !== null
                    ? `${match.homeScore}–${match.awayScore}`
                    : '—';
                return (
                  <ClickableMatchRow key={match.matchId}>
                    <MatchHistoryCell>
                      <MatchHistoryDate dateTime={match.date}>
                        {formatDate(match.date, { dateStyle: 'medium' }) ??
                          match.date}
                      </MatchHistoryDate>
                    </MatchHistoryCell>
                    <MatchHistoryCell>
                      <StretchedMatchRowLink
                        href={`/wedstrijden/${match.matchId}`}
                      >
                        {label}
                      </StretchedMatchRowLink>
                    </MatchHistoryCell>
                    <MatchHistoryCell>
                      <BodyText size="detail" tone="muted">
                        {match.leagueName ?? '—'}
                      </BodyText>
                    </MatchHistoryCell>
                    <NumericHeatCell
                      ratio={computeRatio(match.goals, maxGoals)}
                      isZero={match.goals === 0}
                    >
                      {match.goals}
                    </NumericHeatCell>
                    <NumericHeatCell
                      ratio={computeRatio(match.assists, maxAssists)}
                      isZero={match.assists === 0}
                    >
                      {match.assists}
                    </NumericHeatCell>
                    <NumericHeatCell
                      ratio={computeRatio(
                        match.goals + match.assists,
                        maxTotal,
                      )}
                      isZero={match.goals + match.assists === 0}
                    >
                      {match.goals + match.assists}
                    </NumericHeatCell>
                    <NumericHeatCell
                      title={
                        match.teamGoals > 0
                          ? `${match.goals + match.assists} D+A van ${match.teamGoals} teamgoals`
                          : undefined
                      }
                      ratio={
                        teamGoalSharePct !== null
                          ? computeRatio(teamGoalSharePct, maxTeamGoalShare)
                          : undefined
                      }
                      isZero={
                        teamGoalSharePct === null || teamGoalSharePct === 0
                      }
                    >
                      {teamGoalSharePct !== null ? `${teamGoalSharePct}%` : '—'}
                    </NumericHeatCell>
                    <MatchHistoryCell align="right">
                      <MatchHistoryResultGroup>
                        <MatchHistoryScore>{score}</MatchHistoryScore>
                        {match.outcome ? (
                          <MatchResultBadge outcome={match.outcome} />
                        ) : null}
                      </MatchHistoryResultGroup>
                    </MatchHistoryCell>
                  </ClickableMatchRow>
                );
              })}
            </TableBody>
          </PlayerMatchTable>
        </PlayerTableScrollRegion>
      </DesktopTableFrame>

      <MobileTableFrame>
        <PlayerTableScrollRegion label="Wedstrijden speler">
          <Table>
            <TableHeader>
              <MatchHistoryHeaderRow>
                <MatchHistoryHead>Wedstrijd</MatchHistoryHead>
                <MatchHistoryHead align="right">D/A</MatchHistoryHead>
                <MatchHistoryHead align="right">D+A</MatchHistoryHead>
                <MatchHistoryHead align="right">% teamgoals</MatchHistoryHead>
                <MatchHistoryHead align="right">Uitslag</MatchHistoryHead>
              </MatchHistoryHeaderRow>
            </TableHeader>
            <TableBody>
              {visibleMatches.map((match) => {
                const teamGoalSharePct = getMatchTeamGoalSharePct(match);
                const label = `${match.homeTeamName} – ${match.awayTeamName}`;
                const score =
                  match.homeScore !== null && match.awayScore !== null
                    ? `${match.homeScore}–${match.awayScore}`
                    : '—';
                return (
                  <ClickableMatchRow key={`mobile-${match.matchId}`}>
                    <MatchHistoryCell>
                      <GoldgettersStack gap="sm">
                        <StretchedMatchRowLink
                          href={`/wedstrijden/${match.matchId}`}
                        >
                          {label}
                        </StretchedMatchRowLink>
                        <MatchHistoryDate dateTime={match.date}>
                          {formatDate(match.date, { dateStyle: 'medium' }) ??
                            match.date}
                        </MatchHistoryDate>
                      </GoldgettersStack>
                    </MatchHistoryCell>
                    <MatchHistoryCell align="right">
                      <MonoText>
                        {match.goals}/{match.assists}
                      </MonoText>
                    </MatchHistoryCell>
                    <NumericHeatCell
                      ratio={computeRatio(
                        match.goals + match.assists,
                        maxTotal,
                      )}
                      isZero={match.goals + match.assists === 0}
                    >
                      {match.goals + match.assists}
                    </NumericHeatCell>
                    <NumericHeatCell
                      title={
                        match.teamGoals > 0
                          ? `${match.goals + match.assists} D+A van ${match.teamGoals} teamgoals`
                          : undefined
                      }
                      ratio={
                        teamGoalSharePct !== null
                          ? computeRatio(teamGoalSharePct, maxTeamGoalShare)
                          : undefined
                      }
                      isZero={
                        teamGoalSharePct === null || teamGoalSharePct === 0
                      }
                    >
                      {teamGoalSharePct !== null ? `${teamGoalSharePct}%` : '—'}
                    </NumericHeatCell>
                    <MatchHistoryCell align="right">
                      <MatchHistoryResultGroup>
                        <MatchHistoryScore>{score}</MatchHistoryScore>
                        {match.outcome ? (
                          <MatchResultBadge outcome={match.outcome} />
                        ) : null}
                      </MatchHistoryResultGroup>
                    </MatchHistoryCell>
                  </ClickableMatchRow>
                );
              })}
            </TableBody>
          </Table>
        </PlayerTableScrollRegion>
      </MobileTableFrame>
    </>
  );

  return (
    <section aria-labelledby="player-matches-heading">
      <GoldgettersStack gap="md">
        <GoldgettersToolbarGroup>
          <DisplayTitle asChild size="panel">
            <h2 id="player-matches-heading">Wedstrijden speler</h2>
          </DisplayTitle>
          <GoldgettersBadge tone="subtle">
            {stats.matches.length}
          </GoldgettersBadge>
        </GoldgettersToolbarGroup>

        {hasMore ? (
          <Collapsible open={showAllMatches} onOpenChange={setShowAllMatches}>
            {tables}
            <GoldgettersCenteredRow>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm">
                  {showAllMatches ? (
                    <>
                      Toon minder
                      <ChevronUp size={16} aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      Toon meer ({remainingCount})
                      <ChevronDown size={16} aria-hidden="true" />
                    </>
                  )}
                </Button>
              </CollapsibleTrigger>
            </GoldgettersCenteredRow>
          </Collapsible>
        ) : (
          tables
        )}
      </GoldgettersStack>
    </section>
  );
}

export function PlayerDetail({ data }: { data: PublicPlayerDetailData }) {
  const hasCompetition = data.competition.totals.matches > 0;
  const hasFriendly = data.friendly.totals.matches > 0;
  const showCategoryToggle = hasCompetition && hasFriendly;
  const initialCategory: PlayerStatCategory = hasCompetition
    ? 'competition'
    : 'friendly';
  const [category, setCategory] = useState<PlayerStatCategory>(initialCategory);
  const filterIdPrefix = useId();
  const filterPanelId = `${filterIdPrefix}-panel`;

  const activeStats =
    category === 'competition' ? data.competition : data.friendly;
  const hasRecordedHistory = [data.competition, data.friendly].some(
    (stats) =>
      stats.seasons.length > 0 ||
      stats.matches.length > 0 ||
      stats.assistPartners.length > 0 ||
      stats.goalTimingBuckets.some((bucket) => bucket.goals > 0),
  );
  const showEmptyHistory =
    (data.player.status === 'historical' ||
      data.player.status === 'inactive') &&
    !hasRecordedHistory;

  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="lg">
          <GoldgettersToolbar>
            <BackLink asChild>
              <Link href="/team">
                <ArrowLeft size={16} aria-hidden="true" />
                Terug naar team
              </Link>
            </BackLink>

            {showCategoryToggle ? (
              <FilterTabs
                ariaLabel="Filter spelersstatistieken op type wedstrijd"
                idPrefix={filterIdPrefix}
                onValueChange={setCategory}
                options={CATEGORY_OPTIONS}
                panelId={filterPanelId}
                value={category}
              />
            ) : null}
          </GoldgettersToolbar>

          {showCategoryToggle ? (
            <FilterTabPanel
              focusable
              id={filterPanelId}
              labelledBy={getFilterTabId(filterIdPrefix, category)}
            >
              <GoldgettersStack gap="lg">
                <PlayerHero data={data} stats={activeStats} />
                {showEmptyHistory ? <PlayerHistoryEmptyState /> : null}
                <SeasonsSection stats={activeStats} />
                <AssistPartnersSection stats={activeStats} />
                <GoalTimingSection stats={activeStats} />
                <PlayerMatchesSection stats={activeStats} />
              </GoldgettersStack>
            </FilterTabPanel>
          ) : (
            <GoldgettersStack gap="lg">
              <PlayerHero data={data} stats={activeStats} />
              {showEmptyHistory ? <PlayerHistoryEmptyState /> : null}
              <SeasonsSection stats={activeStats} />
              <AssistPartnersSection stats={activeStats} />
              <GoalTimingSection stats={activeStats} />
              <PlayerMatchesSection stats={activeStats} />
            </GoldgettersStack>
          )}
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
