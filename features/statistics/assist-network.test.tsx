import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PublicAssistPairRow } from './data';
import { AssistNetworkSection } from './assist-network';

function makePairs(count: number): PublicAssistPairRow[] {
  return Array.from({ length: count }, (_, index) => ({
    passerId: String(index + 1),
    passerName: `Passer ${index + 1}`,
    passerPhoto: null,
    scorerId: String(index + 100),
    scorerName: `Scorer ${index + 1}`,
    scorerPhoto: null,
    count: count - index,
  }));
}

function makePlayers(pairs: readonly PublicAssistPairRow[]) {
  return [
    ...new Map(
      pairs.flatMap((pair) => [
        [
          pair.passerId,
          { playerId: pair.passerId, playerName: pair.passerName },
        ] as const,
        [
          pair.scorerId,
          { playerId: pair.scorerId, playerName: pair.scorerName },
        ] as const,
      ]),
    ).values(),
  ];
}

const emptyMessage = 'Geen goals geregistreerd voor deze selectie.';

function switchToMatrixTab() {
  const tab = screen.getByRole('tab', { name: 'Assistmatrix' });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
}

describe('AssistNetworkSection', () => {
  it('renders the empty message when no assist pairs exist', () => {
    render(
      <AssistNetworkSection
        pairs={[]}
        players={[]}
        emptyMessage={emptyMessage}
      />,
    );

    expect(screen.getByText(emptyMessage)).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('switches to a linked, full-width matrix with diagonal unassisted goals', () => {
    const pairs: PublicAssistPairRow[] = [
      {
        passerId: '1',
        passerName: 'Jan Janssens',
        passerPhoto: {
          src: '/api/media/file/jan-w480.webp',
          alt: 'Jan Janssens',
        },
        scorerId: '2',
        scorerName: 'Piet Peeters',
        scorerPhoto: {
          src: '/api/media/file/piet-w480.webp',
          alt: 'Piet Peeters',
        },
        count: 5,
      },
      {
        passerId: '1',
        passerName: 'Jan Janssens',
        passerPhoto: {
          src: '/api/media/file/jan-w480.webp',
          alt: 'Jan Janssens',
        },
        scorerId: '1',
        scorerName: 'Jan Janssens',
        scorerPhoto: {
          src: '/api/media/file/jan-w480.webp',
          alt: 'Jan Janssens',
        },
        count: 3,
      },
      {
        passerId: '2',
        passerName: 'Piet Peeters',
        scorerId: '1',
        scorerName: 'Jan Janssens',
        count: 2,
      },
    ];
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={[
          { playerId: '1', playerName: 'Jan Janssens' },
          { playerId: '2', playerName: 'Piet Peeters' },
        ]}
        emptyMessage={emptyMessage}
      />,
    );

    expect(screen.queryByRole('table')).toBeNull();
    switchToMatrixTab();

    const matrix = screen.getByRole('table', {
      name: 'Assistmatrix: aangever per doelpuntenmaker',
    });
    const scrollRegion = matrix.closest('[role="region"]');
    expect(matrix.className).toContain('w-full');
    expect(matrix.className).toContain('table-fixed');
    expect(matrix.parentElement?.getAttribute('data-slot')).toBe(
      'table-container',
    );
    expect(scrollRegion?.className).toContain('overflow-x-auto');
    expect(scrollRegion?.getAttribute('tabindex')).toBe('0');
    expect(scrollRegion?.getAttribute('style')).toContain('--matrix-min-width');
    const unassistedCell = within(matrix).getByRole('cell', {
      name: 'Jan Janssens naar Jan Janssens: 3 goals zonder assist',
    });
    expect(within(unassistedCell).getByText('3')).toBeTruthy();
    expect(unassistedCell.className).toContain('ring-1');
    const assistedCell = within(matrix).getByRole('cell', {
      name: 'Jan Janssens naar Piet Peeters: 5 assists',
    });
    expect(assistedCell.hasAttribute('tabindex')).toBe(false);
    expect(assistedCell.className).toContain('text-brand-accent-foreground');
    expect(within(matrix).getAllByRole('link')).toHaveLength(4);
    expect(
      within(matrix).getAllByRole('link', { name: 'Speler Jan Janssens' }),
    ).toHaveLength(2);
    expect(
      within(matrix).getAllByRole('img', { name: 'Jan Janssens' }),
    ).toHaveLength(2);
  });

  it('shows exact directed counts and fades zero cells in the adjacency matrix', () => {
    const pairs: PublicAssistPairRow[] = [
      {
        passerId: 'a',
        passerName: 'Aline A',
        scorerId: 'b',
        scorerName: 'Bram B',
        count: 3,
      },
      {
        passerId: 'b',
        passerName: 'Bram B',
        scorerId: 'a',
        scorerName: 'Aline A',
        count: 2,
      },
      {
        passerId: 'a',
        passerName: 'Aline A',
        scorerId: 'c',
        scorerName: 'Cleo C',
        count: 1,
      },
    ];
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={makePlayers(pairs)}
        emptyMessage={emptyMessage}
      />,
    );

    switchToMatrixTab();

    const matrix = screen.getByRole('table', {
      name: 'Assistmatrix: aangever per doelpuntenmaker',
    });
    expect(
      within(
        within(matrix).getByRole('cell', {
          name: 'Aline A naar Bram B: 3 assists',
        }),
      ).getByText('3'),
    ).toBeTruthy();
    expect(
      within(
        within(matrix).getByRole('cell', {
          name: 'Bram B naar Aline A: 2 assists',
        }),
      ).getByText('2'),
    ).toBeTruthy();
    const zeroCell = within(matrix).getByRole('cell', {
      name: 'Bram B naar Cleo C: 0 assists',
    });
    expect(within(zeroCell).getByText('0')).toBeTruthy();
    expect(zeroCell.className).toContain('bg-brand-surface/25');
    expect(zeroCell.className).toContain('text-brand-muted');
  });

  it('sums reciprocal and one-way pairs with explicit directionality, monogram fallback, and share chip', () => {
    const pairs: PublicAssistPairRow[] = [
      {
        passerId: '1',
        passerName: 'Jan Janssens',
        scorerId: '2',
        scorerName: 'Piet Peeters',
        count: 5,
      },
      {
        passerId: '2',
        passerName: 'Piet Peeters',
        scorerId: '1',
        scorerName: 'Jan Janssens',
        count: 2,
      },
      {
        passerId: '3',
        passerName: 'Karel Karelse',
        scorerId: '4',
        scorerName: 'Kim',
        count: 4,
      },
      {
        passerId: '3',
        passerName: 'Karel Karelse',
        scorerId: '3',
        scorerName: 'Karel Karelse',
        count: 6,
      },
    ];
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={makePlayers(pairs)}
        emptyMessage={emptyMessage}
      />,
    );

    const podium = screen.getByRole('list', {
      name: "Top duo's met samengetelde assists",
    });
    const rows = within(podium).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(podium.className).toContain('grid-cols-1');
    expect(podium.className).toContain('md:grid-cols-3');
    expect(within(rows[0]).getByLabelText('Rang 1')).toBeTruthy();
    expect(within(rows[1]).getByLabelText('Rang 2')).toBeTruthy();
    expect(
      within(rows[0])
        .getByRole('link', { name: 'Speler Jan Janssens' })
        .getAttribute('href'),
    ).toBe('/team/1');
    expect(within(rows[0]).getByText('7')).toBeTruthy();
    expect(within(rows[0]).getByText('64% van assists')).toBeTruthy();
    expect(within(rows[0]).getByText('Jan→Piet 5')).toBeTruthy();
    expect(within(rows[0]).getByText('Piet→Jan 2')).toBeTruthy();
    expect(within(rows[1]).getByText('Karel→Kim 4')).toBeTruthy();
    expect(within(rows[1]).getByText('Kim→Karel 0')).toBeTruthy();
    expect(within(rows[1]).getByText('KI')).toBeTruthy();
    expect(within(rows[0]).getByText('JJ')).toBeTruthy();
    expect(
      within(rows[0]).getByText(
        'Jan Janssens naar Piet Peeters: 5 assists, Piet Peeters naar Jan Janssens: 2 assists',
      ),
    ).toBeTruthy();
  });

  it('caps the default list at 10 with an expand toggle, podium split, and tie markers', () => {
    const pairs: PublicAssistPairRow[] = [
      ...makePairs(12),
      {
        passerId: '50',
        passerName: 'Nils A',
        scorerId: '51',
        scorerName: 'Robin B',
        count: 5,
      },
    ];
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={makePlayers(pairs)}
        emptyMessage={emptyMessage}
      />,
    );

    const podium = screen.getByRole('list', {
      name: "Top duo's met samengetelde assists",
    });
    expect(within(podium).getAllByRole('listitem')).toHaveLength(3);

    const rest = screen.getByRole('list', {
      name: "Overige duo's met samengetelde assists",
    });
    expect(rest.className).toContain('grid-cols-1');
    expect(rest.className).toContain('md:grid-cols-2');
    expect(within(rest).getAllByRole('listitem')).toHaveLength(7);

    const tiedBadges = screen.getAllByText('=8');
    expect(tiedBadges).toHaveLength(2);
    expect(screen.getAllByLabelText('Gedeelde rang 8')).toHaveLength(2);

    const toggle = screen.getByRole('button', { name: 'Toon alle 13' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);

    expect(within(rest).getAllByRole('listitem')).toHaveLength(10);
    expect(
      screen
        .getByRole('button', { name: 'Toon top 10' })
        .getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('shows only the matrix when only unassisted goals exist', () => {
    const pairs: PublicAssistPairRow[] = [
      {
        passerId: '1',
        passerName: 'Solo Player',
        scorerId: '1',
        scorerName: 'Solo Player',
        count: 3,
      },
    ];
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={[{ playerId: '1', playerName: 'Solo Player' }]}
        emptyMessage={emptyMessage}
      />,
    );

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(
      screen.getByRole('table', {
        name: 'Assistmatrix: aangever per doelpuntenmaker',
      }),
    ).toBeTruthy();
  });

  it('keeps the scrollable matrix free of per-cell tab stops', () => {
    const pairs = makePairs(12);
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={makePlayers(pairs)}
        emptyMessage={emptyMessage}
      />,
    );

    switchToMatrixTab();

    const matrix = screen.getByRole('table', {
      name: 'Assistmatrix: aangever per doelpuntenmaker',
    });
    const scrollRegion = matrix.closest('[role="region"]');
    expect(matrix.querySelectorAll('tbody tr')).toHaveLength(24);
    expect(matrix.querySelectorAll('thead th')).toHaveLength(25);
    expect(scrollRegion?.getAttribute('tabindex')).toBe('0');
    expect(matrix.querySelectorAll('td[tabindex]')).toHaveLength(0);
    expect(matrix.querySelectorAll('tbody td').length).toBe(576);
  });
});
