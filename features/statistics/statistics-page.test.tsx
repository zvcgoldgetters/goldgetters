import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StatisticsPage } from './statistics-page';
import type { PublicStatisticsData } from './data';

const { findPublicStatistics, findPublicOpponentStatistics } = vi.hoisted(
  () => ({
    findPublicStatistics: vi.fn(),
    findPublicOpponentStatistics: vi.fn(),
  }),
);

vi.mock('./data', () => ({
  findPublicStatistics,
  findPublicOpponentStatistics,
}));

vi.mock('./statistics-view', () => ({
  StatisticsContent: () => <div>Statistics content</div>,
  StatisticsPageLayout: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));

const statisticsData = {
  seasons: [{ id: 8, name: '2025-2026' }],
  selectedSeasonId: '8',
} as unknown as PublicStatisticsData;

describe('StatisticsPage breadcrumbs', () => {
  beforeEach(() => {
    findPublicStatistics.mockReset();
    findPublicOpponentStatistics.mockReset();
  });

  it('labels season routes and links to the statistics index', async () => {
    findPublicStatistics.mockResolvedValue(statisticsData);

    render(await StatisticsPage({ seasonId: '8' }));

    const breadcrumb = screen.getByRole('navigation', { name: 'Navigatiepad' });
    expect(
      within(breadcrumb)
        .getByRole('link', { name: 'Statistieken' })
        .getAttribute('href'),
    ).toBe('/statistieken');
    expect(
      within(breadcrumb).getByText('2025-2026').getAttribute('aria-current'),
    ).toBe('page');
  });

  it('labels the all-seasons route without linking the current page', async () => {
    findPublicStatistics.mockResolvedValue({
      ...statisticsData,
      selectedSeasonId: null,
    });
    findPublicOpponentStatistics.mockResolvedValue([]);

    render(await StatisticsPage({ seasonId: 'all' }));

    const breadcrumb = screen.getByRole('navigation', { name: 'Navigatiepad' });
    const currentPage = within(breadcrumb).getByText('Alle seizoenen');
    expect(currentPage.getAttribute('aria-current')).toBe('page');
    expect(currentPage.closest('a')).toBeNull();
  });
});
