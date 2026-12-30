import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  PlayerAssistButterflyChart,
  PlayerGoalTimingChart,
  PlayerRatioDonut,
  PlayerSeasonTrendChart,
} from './player-charts';
import type {
  PlayerAssistPartnerRow,
  PlayerGoalTimingBucket,
  PlayerSeasonRow,
} from '@/lib/player-stats';

vi.mock('recharts', () => ({
  Bar: ({ children }: { children?: ReactNode }) => <>{children}</>,
  BarChart: ({ children }: { children?: ReactNode }) => <>{children}</>,
  CartesianGrid: () => null,
  /* eslint-disable id-length -- Recharts' LabelList callback shape requires x/y keys. */
  LabelList: ({
    content,
  }: {
    content?: (props: {
      x: number;
      y: number;
      width: number;
      height: number;
      value: number;
    }) => ReactNode;
  }) => (
    <svg>
      {content?.({ x: 20, y: 10, width: 40, height: 12, value: 3 })}
      {content?.({ x: 20, y: 10, width: 40, height: 12, value: 0 })}
    </svg>
  ),
  /* eslint-enable id-length */
  ReferenceLine: () => null,
  XAxis: ({ tickFormatter }: { tickFormatter?: (value: number) => string }) => (
    <span data-testid="x-axis-tick">{tickFormatter?.(-2)}</span>
  ),
  YAxis: ({ tickFormatter }: { tickFormatter?: (value: number) => string }) => (
    <span data-testid="y-axis-tick">{tickFormatter?.(1.25)}</span>
  ),
}));

vi.mock('@/components/goldgetters/design/charts', () => ({
  GOLDGETTERS_MONO_CHART_TICK: {},
  GoldgettersChartFrame: ({
    children,
    ariaLabel,
    ariaDescribedBy,
  }: {
    children: ReactNode;
    ariaLabel: string;
    ariaDescribedBy?: string;
  }) => (
    <section
      role="img"
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
    >
      {children}
    </section>
  ),
  OutsideBarValueLabel: ({ label }: { label: string }) => <text>{label}</text>,
  BreakdownDonutChart: ({
    title,
    subtitle,
    centerValue,
    ariaLabel,
  }: {
    title: string;
    subtitle: string;
    centerValue: number;
    ariaLabel: string;
  }) => (
    <section role="img" aria-label={ariaLabel}>
      <h2>{title}</h2>
      <span>{subtitle}</span>
      <output>{centerValue}</output>
    </section>
  ),
}));

vi.mock('@/components/goldgetters/design/typography', () => ({
  BodyText: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  MonoText: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

vi.mock('@/components/ui/chart', () => ({
  ChartContainer: ({
    children,
    'aria-label': ariaLabel,
  }: {
    children: ReactNode;
    'aria-label': string;
  }) => <section aria-label={ariaLabel}>{children}</section>,
  ChartLegend: ({ content }: { content: ReactNode }) => <>{content}</>,
  ChartLegendContent: () => null,
  ChartTooltip: ({ content }: { content: ReactNode }) => <>{content}</>,
  ChartTooltipContent: ({
    formatter,
  }: {
    formatter?: (
      value: number,
      name: string,
      item: { payload?: Record<string, number> },
    ) => ReactNode;
  }) => (
    <div data-testid="tooltip-formats">
      {formatter?.(12, 'teamGoalSharePct', {
        payload: { goals: 8, assists: 6, teamGoalsPlayed: 67 },
      })}
      {formatter?.(9, 'teamAssistSharePct', {
        payload: { goals: 8, assists: 6, teamGoalsPlayed: 67 },
      })}
      {formatter?.(1.25, 'goalsPerMatch', { payload: {} })}
      {formatter?.(0.5, 'assistsPerMatch', { payload: {} })}
      {formatter?.(4, 'assistedByNeg', {
        payload: {
          assistedByPct: 40,
          assistedBy: 4,
          playerReceivedTotal: 10,
          assistsGivenPct: 50,
          assistsGivenCount: 3,
          partnerReceivedTotal: 6,
        },
      })}
      {formatter?.(3, 'assistsGiven', {
        payload: {
          assistedByPct: 40,
          assistedBy: 4,
          playerReceivedTotal: 10,
          assistsGivenPct: 50,
          assistsGivenCount: 3,
          partnerReceivedTotal: 6,
        },
      })}
      {formatter?.(0, 'assistedByNeg', {})}
    </div>
  ),
}));

const seasonRows: PlayerSeasonRow[] = [
  {
    seasonId: 'newer',
    seasonName: '2025-2026',
    matches: 10,
    goals: 8,
    assists: 6,
    yellowCards: 1,
    redCards: 0,
    wins: 5,
    draws: 2,
    losses: 3,
    teamGoalsPlayed: 67,
    goalsPerMatch: 0.8,
    assistsPerMatch: 0.6,
    teamGoalSharePct: 12,
    teamAssistSharePct: 9,
  },
  {
    seasonId: 'older',
    seasonName: '2024-2025',
    matches: 8,
    goals: 4,
    assists: 2,
    yellowCards: 0,
    redCards: 0,
    wins: 4,
    draws: 1,
    losses: 3,
    teamGoalsPlayed: 40,
    goalsPerMatch: 0.5,
    assistsPerMatch: 0.25,
    teamGoalSharePct: 10,
    teamAssistSharePct: 5,
  },
];

const partner: PlayerAssistPartnerRow = {
  partnerId: '12',
  partnerName: 'Bjorn Oud',
  assistedBy: 4,
  assistsGiven: 3,
  total: 7,
  playerReceivedTotal: 10,
  partnerReceivedTotal: 6,
  assistedByPct: 40,
  assistsGivenPct: 50,
};

const partnerWithSameTopShare: PlayerAssistPartnerRow = {
  ...partner,
  partnerId: '13',
  partnerName: 'Alex Test',
  total: 6,
};

const lowerSharePartner: PlayerAssistPartnerRow = {
  ...partner,
  partnerId: '14',
  partnerName: 'Sam Test',
  assistedBy: 2,
  assistsGiven: 1,
  total: 3,
  playerReceivedTotal: 10,
  partnerReceivedTotal: 5,
  assistedByPct: 20,
  assistsGivenPct: 20,
};

describe('player charts', () => {
  it('renders the player contribution ratio and handles empty totals', () => {
    const { rerender } = render(<PlayerRatioDonut goals={8} assists={6} />);

    expect(
      screen.getByRole('img', { name: /8 doelpunten, 6 assists/ }).textContent,
    ).toContain('14 doelpunten + assists');

    rerender(<PlayerRatioDonut goals={0} assists={0} />);
    expect(
      screen.getByRole('img', { name: /0 doelpunten, 0 assists/ }).textContent,
    ).toContain('0 doelpunten + assists');
  });

  it('renders total, per-match, team-share and empty season states', () => {
    const { rerender } = render(
      <PlayerSeasonTrendChart seasons={seasonRows} />,
    );
    expect(
      screen.getByRole('img', {
        name: 'Doelpunten en assists per seizoen',
      }),
    ).toBeTruthy();

    rerender(<PlayerSeasonTrendChart seasons={seasonRows} mode="perMatch" />);
    expect(
      screen.getByRole('img', {
        name: 'Gemiddeld aantal doelpunten en assists per wedstrijd per seizoen',
      }),
    ).toBeTruthy();
    expect(screen.getByTestId('y-axis-tick').textContent).toBe('1,3');

    rerender(<PlayerSeasonTrendChart seasons={seasonRows} mode="teamShare" />);
    expect(
      screen.getByRole('img', {
        name: 'Aandeel van speler in teamgoals per seizoen',
      }),
    ).toBeTruthy();
    expect(
      screen.getAllByTestId('tooltip-formats').at(-1)?.textContent,
    ).toContain('12% (8 van 67 teamgoals)');

    rerender(<PlayerSeasonTrendChart seasons={[]} />);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('renders count and percentage assist modes, including the minimum-partner state', () => {
    const { rerender } = render(
      <PlayerAssistButterflyChart partners={[partner]} />,
    );
    expect(
      screen.getByRole('img', {
        name: 'Top assistpartners: links assist van, rechts assist aan',
      }),
    ).toBeTruthy();
    const assistChart = screen.getByRole('img', {
      name: 'Top assistpartners: links assist van, rechts assist aan',
    });
    const assistDescription = document.getElementById(
      assistChart.getAttribute('aria-describedby') ?? '',
    );
    expect(assistDescription?.textContent).toContain(
      'Bjorn Oud: Assist van 40% (4 van 10 assists); Assist aan 50% (3 van 6 assists)',
    );
    expect(screen.getByTestId('x-axis-tick').textContent).toBe('2');

    rerender(
      <PlayerAssistButterflyChart
        partners={[partner, lowerSharePartner, partnerWithSameTopShare]}
        mode="percent"
      />,
    );
    expect(
      screen.getByRole('img', {
        name: /Top assistpartners in procenten/,
      }),
    ).toBeTruthy();
    expect(screen.getByTestId('x-axis-tick').textContent).toBe('2%');
    expect(screen.getByTestId('tooltip-formats').textContent).toContain(
      'Assist van: 40% (4/10 assists)',
    );
    expect(screen.getByTestId('tooltip-formats').textContent).toContain(
      'Assist aan: 50% (3/6 assists)',
    );

    rerender(
      <PlayerAssistButterflyChart
        partners={[{ ...partner, total: 2 }]}
        mode="percent"
      />,
    );
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText(/minstens 3 assists/)).toBeTruthy();

    rerender(<PlayerAssistButterflyChart partners={[]} />);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('renders goal timing only when there are goals', () => {
    const buckets: PlayerGoalTimingBucket[] = [
      { label: "1-5'", goals: 1 },
      { label: "55+'", goals: 0 },
    ];
    const { rerender } = render(
      <PlayerGoalTimingChart buckets={buckets} sampleSize={1} />,
    );
    expect(
      screen.getByRole('img', {
        name: /Tijdstip van doelpunten per 5 minuten.*1 doelpunten in totaal/,
      }),
    ).toBeTruthy();

    rerender(
      <PlayerGoalTimingChart
        buckets={[{ label: "1-5'", goals: 0 }]}
        sampleSize={0}
      />,
    );
    expect(screen.queryByRole('img')).toBeNull();
  });
});
