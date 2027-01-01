import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NewsList } from './news-list';

vi.mock('next/image', () => ({
  default: (props: { alt?: string; src?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt ?? ''} src={props.src ?? ''} />
  ),
}));

const article = (id: string, title: string, publishedAt: string | null) => ({
  id,
  title,
  slug: id,
  publishedAt,
  excerpt: `${title} bracht de supporters samen in een sfeervolle sporthal.`,
  readingTimeMinutes: 2,
  image: null,
});

describe('NewsList', () => {
  it('renders the intro with total count, a featured article, and a 3-column card grid with CTAs', () => {
    render(
      <NewsList
        currentPage={1}
        totalPages={1}
        totalArticles={3}
        articles={[
          article('news-1', 'Sterke seizoensstart', '2026-03-10T12:00:00.000Z'),
          article('news-2', 'Voorbeschouwing', '2026-03-08T12:00:00.000Z'),
          article('news-3', 'Clubupdate', null),
        ]}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Nieuws & Verslagen.' }),
    ).toBeTruthy();
    expect(screen.getByText('Clubnieuws & Verslagen')).toBeTruthy();
    expect(screen.getByText('3 berichten')).toBeTruthy();
    expect(screen.getByText('Uitgelicht')).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Sterke seizoensstart' }),
    ).toBeTruthy();
    expect(screen.getByText('10 mrt 2026')).toBeTruthy();
    expect(screen.getAllByText('2 min')).toHaveLength(3);
    expect(screen.getAllByText('ZVC')).toHaveLength(3);
    expect(
      screen.getByRole('link', { name: 'RSS-feed' }).getAttribute('href'),
    ).toBe('/rss.xml');
    expect(
      screen.getByRole('link', { name: 'Lees verslag' }).getAttribute('href'),
    ).toBe('/nieuws/news-1');
    expect(
      screen
        .getAllByRole('link', { name: 'Lees meer' })
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/nieuws/news-2', '/nieuws/news-3']);
    expect(screen.getByRole('heading', { level: 1 }).className).not.toContain(
      'text-gold',
    );
    expect(
      document.querySelector('ul.md\\:grid-cols-2.lg\\:grid-cols-3'),
    ).not.toBeNull();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Voorbeschouwing' })
        .className,
    ).toContain('text-[1.25rem]');
    expect(
      document.querySelectorAll('ul.md\\:grid-cols-2.lg\\:grid-cols-3 li'),
    ).toHaveLength(2);
  });

  it('uses the generated image variant on both featured and regular cards', () => {
    render(
      <NewsList
        articles={[
          {
            ...article('news-image-1', 'Nieuws met foto 1', null),
            image: {
              src: '/api/media/file/w960-1.webp',
              alt: 'Wedstrijdmoment 1',
            },
          },
          {
            ...article('news-image-2', 'Nieuws met foto 2', null),
            image: {
              src: '/api/media/file/w960-2.webp',
              alt: 'Wedstrijdmoment 2',
            },
          },
        ]}
        currentPage={1}
        totalPages={1}
        totalArticles={2}
      />,
    );

    expect(
      screen
        .getByRole('img', { name: 'Wedstrijdmoment 1' })
        .getAttribute('src'),
    ).toBe('/api/media/file/w960-1.webp');
    expect(
      screen
        .getByRole('img', { name: 'Wedstrijdmoment 2' })
        .getAttribute('src'),
    ).toBe('/api/media/file/w960-2.webp');
    expect(screen.queryByText('ZVC')).toBeNull();
  });

  it('shows a useful empty state when no published news exists', () => {
    render(
      <NewsList
        articles={[]}
        currentPage={1}
        totalPages={1}
        totalArticles={0}
      />,
    );

    expect(
      screen.getByText('Er zijn momenteel geen nieuwsberichten gepubliceerd.'),
    ).toBeTruthy();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toBe('RSS-feed');
    expect(links[0].getAttribute('href')).toBe('/rss.xml');
  });

  it('omits invalid publication dates', () => {
    render(
      <NewsList
        articles={[article('news-2', 'Clubbericht', 'invalid-date')]}
        currentPage={1}
        totalPages={1}
        totalArticles={1}
      />,
    );

    expect(screen.queryByRole('time')).toBeNull();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Clubbericht' }),
    ).toBeTruthy();
  });

  it('provides rounded accessible links between listing pages', () => {
    const { rerender } = render(
      <NewsList
        articles={[article('news-1', 'Artikel 1', null)]}
        currentPage={1}
        totalPages={2}
        totalArticles={13}
      />,
    );

    const navigation = screen.getByRole('navigation', {
      name: 'Paginatie nieuwsberichten',
    });
    const nextLink = screen.getByRole('link', {
      name: 'Volgende pagina met nieuwsberichten',
    });
    expect(nextLink.getAttribute('href')).toBe('/nieuws/pagina/2');
    expect(nextLink.className).toContain('rounded-md');
    expect(
      screen.queryByRole('link', { name: 'Vorige pagina met nieuwsberichten' }),
    ).toBeNull();
    expect(navigation.textContent).toContain('Pagina 1 van 2');

    rerender(
      <NewsList
        articles={[article('news-13', 'Artikel 13', null)]}
        currentPage={2}
        totalPages={2}
        totalArticles={13}
      />,
    );

    expect(
      screen
        .getByRole('link', { name: 'Vorige pagina met nieuwsberichten' })
        .getAttribute('href'),
    ).toBe('/nieuws');
    expect(
      screen.queryByRole('link', {
        name: 'Volgende pagina met nieuwsberichten',
      }),
    ).toBeNull();
    expect(navigation.textContent).toContain('Pagina 2 van 2');
    const breadcrumb = screen.getByRole('navigation', { name: 'Navigatiepad' });
    expect(
      within(breadcrumb)
        .getByRole('link', { name: 'Nieuws & Verslagen.' })
        .getAttribute('href'),
    ).toBe('/nieuws');
    expect(
      within(breadcrumb).getByText('Pagina 2').getAttribute('aria-current'),
    ).toBe('page');
  });
});
