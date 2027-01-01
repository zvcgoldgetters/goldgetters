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

const emptyMessage = "Geen assist-duo's geregistreerd.";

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
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows accessible network edges and a linked, full-width assist matrix', () => {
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

    const svg = screen.getByRole('group', {
      name: 'Top 2 assistrelaties, van aangever naar doelpuntenmaker',
    });
    const edges = within(svg).getAllByRole('img');
    expect(edges).toHaveLength(2);
    expect(edges[0].getAttribute('aria-label')).toBe(
      'Jan Janssens assisteert Piet Peeters: 5 assists',
    );
    expect(edges[0].querySelector('title')?.textContent).toBe(
      'Jan Janssens assisteert Piet Peeters: 5 assists',
    );
    expect(edges.every((edge) => edge.getAttribute('tabindex') === '0')).toBe(
      true,
    );
    expect(svg.querySelector('marker')?.getAttribute('markerUnits')).toBe(
      'userSpaceOnUse',
    );
    expect(edges.map((edge) => edge.getAttribute('opacity'))).toEqual([
      '0.4',
      '0.4',
    ]);

    const matrix = screen.getByRole('table', {
      name: 'Assistmatrix: aangever per doelpuntenmaker',
    });
    expect(matrix.className).toContain('w-full');
    expect(matrix.className).toContain('table-fixed');
    expect(matrix.parentElement?.className).toContain('overflow-hidden');
    const highlightedCell = within(matrix).getByRole('cell', {
      name: 'Jan Janssens naar Piet Peeters: 5 assists',
    });
    expect(highlightedCell.getAttribute('tabindex')).toBe('0');
    expect(svg.querySelectorAll('image')).toHaveLength(2);
    expect(within(matrix).getAllByRole('link')).toHaveLength(4);
    expect(
      within(matrix).getAllByRole('link', { name: 'Speler Jan Janssens' }),
    ).toHaveLength(2);
    expect(
      within(matrix).getAllByRole('img', { name: 'Jan Janssens' }),
    ).toHaveLength(2);
    const firstNode = within(svg).getAllByRole('link')[0];
    expect(firstNode.getAttribute('aria-label')).toContain('assists gegeven');
    expect(firstNode.getAttribute('title')).toContain('assists ontvangen');

    fireEvent.pointerEnter(highlightedCell);
    expect(edges[0].getAttribute('opacity')).toBe('1');
    expect(edges[1].getAttribute('opacity')).toBe('0.1');
    fireEvent.pointerLeave(highlightedCell);
    expect(edges.every((edge) => edge.getAttribute('opacity') === '0.4')).toBe(
      true,
    );

    fireEvent.focus(firstNode);
    expect(edges[0].getAttribute('opacity')).toBe('1');
    expect(edges[1].getAttribute('opacity')).toBe('1');
  });

  it('limits the network to eight strongest directed pairs and scales stroke width by assists', () => {
    const pairs = makePairs(12);
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={makePlayers(pairs)}
        emptyMessage={emptyMessage}
      />,
    );

    const svg = screen.getByRole('group', {
      name: 'Top 8 assistrelaties, van aangever naar doelpuntenmaker',
    });
    const edges = within(svg).getAllByRole('img');
    const widths = edges.map((edge) =>
      Number(edge.getAttribute('stroke-width')),
    );
    expect(edges).toHaveLength(8);
    expect(within(svg).getAllByRole('link')).toHaveLength(16);
    expect(widths[0]).toBeGreaterThan(widths.at(-1) ?? 0);
    expect(
      screen.getByText(/Alleen de 8 sterkste gerichte assistrelaties/),
    ).toBeTruthy();
    expect(screen.queryByText(/zodat iedereen/)).toBeNull();
    expect(screen.queryByText(/extra verbindingen/)).toBeNull();
    expect(
      screen.getByRole('table', {
        name: 'Assistmatrix: aangever per doelpuntenmaker',
      }).className,
    ).toContain('table-fixed');
    expect(screen.queryByRole('list', { name: "Gerichte assist-duo's" })).toBe(
      null,
    );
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

    const matrix = screen.getByRole('table', {
      name: 'Assistmatrix: aangever per doelpuntenmaker',
    });
    expect(
      within(matrix).getByRole('cell', {
        name: 'Aline A naar Bram B: 3 assists',
      }).textContent,
    ).toBe('3');
    expect(
      within(matrix).getByRole('cell', {
        name: 'Bram B naar Aline A: 2 assists',
      }).textContent,
    ).toBe('2');
    const zeroCell = within(matrix).getByRole('cell', {
      name: 'Bram B naar Cleo C: 0 assists',
    });
    expect(zeroCell.textContent).toBe('0');
    expect(zeroCell.className).toContain('bg-brand-surface/25');
    expect(zeroCell.className).toContain('text-brand-ink/40');
    expect(screen.queryByText('Assiststromen')).toBeNull();
    expect(
      screen.queryByRole('group', {
        name: 'Sankey-diagram van aangever naar doelpuntenmaker',
      }),
    ).toBeNull();
  });

  it('sums reciprocal and one-way pairs once, with each direction visible', () => {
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
        scorerName: 'Luc Lucasse',
        count: 4,
      },
    ];
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={makePlayers(pairs)}
        emptyMessage={emptyMessage}
      />,
    );

    const duos = screen.getByRole('list', {
      name: "Duo's met samengetelde assists",
    });
    const rows = within(duos).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(duos.className).not.toContain('grid-cols-2');
    expect(
      within(rows[0])
        .getByRole('link', { name: 'Speler Jan Janssens' })
        .getAttribute('href'),
    ).toBe('/team/1');
    expect(within(rows[0]).getByText('7')).toBeTruthy();
    expect(within(rows[0]).getByText('5 → 2 per richting')).toBeTruthy();
    expect(within(rows[1]).getByText('4 → 0 per richting')).toBeTruthy();
  });

  it('replaces the directed-pair list with a full keyboard-accessible matrix', () => {
    const pairs = makePairs(12);
    render(
      <AssistNetworkSection
        pairs={pairs}
        players={makePlayers(pairs)}
        emptyMessage={emptyMessage}
      />,
    );

    const matrix = screen.getByRole('table', {
      name: 'Assistmatrix: aangever per doelpuntenmaker',
    });
    expect(matrix.querySelectorAll('tbody tr')).toHaveLength(24);
    expect(matrix.querySelectorAll('thead th')).toHaveLength(25);
    expect(matrix.querySelectorAll('td[tabindex="0"]')).toHaveLength(576);
    expect(screen.queryByRole('list', { name: "Gerichte assist-duo's" })).toBe(
      null,
    );
  });
});
