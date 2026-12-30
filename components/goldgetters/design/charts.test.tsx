import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GoldgettersChartFrame } from './charts';

vi.mock('@/components/ui/chart', () => ({
  ChartContainer: ({
    children,
    ...props
  }: {
    children: ReactNode;
    role?: string;
    'aria-label'?: string;
    'aria-describedby'?: string;
  }) => <div {...props}>{children}</div>,
  ChartLegend: () => null,
  ChartLegendContent: () => null,
  ChartTooltip: () => null,
  ChartTooltipContent: () => null,
}));

describe('GoldgettersChartFrame', () => {
  it('exposes an accessible chart name and associated description', () => {
    render(
      <>
        <p id="chart-description">Bjorn Oud: Assist van 40%, assist aan 50%.</p>
        <GoldgettersChartFrame
          config={{}}
          ariaLabel="Top assistpartners"
          ariaDescribedBy="chart-description"
        >
          <div />
        </GoldgettersChartFrame>
      </>,
    );

    const chart = screen.getByRole('img', { name: 'Top assistpartners' });
    expect(chart.getAttribute('aria-describedby')).toBe('chart-description');
  });
});
