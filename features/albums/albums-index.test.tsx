import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AlbumsIndex } from './albums-index';
import type { PublishedAlbumPage } from './data';

const populatedPage: PublishedAlbumPage = {
  albums: [
    {
      id: 1,
      slug: 'galawedstrijd-2026-1',
      title: 'Galawedstrijd 2026',
      eventDate: '2026-03-16T00:00:00.000Z',
      seasonLabel: '2025-2026',
      photoCount: 12,
      coverImage: {
        src: '/api/media/file/cover-w960.webp',
        alt: 'Galawedstrijd cover',
      },
    },
    {
      id: 2,
      slug: 'clubfeest-2025-2',
      title: 'Clubfeest 2025',
      eventDate: '2025-05-10T00:00:00.000Z',
      seasonLabel: '2024-2025',
      photoCount: 8,
      coverImage: null,
    },
  ],
  page: 1,
  totalPages: 1,
  totalAlbums: 2,
  totalPhotos: 20,
  hasNextPage: false,
  hasPrevPage: false,
};

afterEach(cleanup);

describe('AlbumsIndex', () => {
  it('renders featured album spotlight, season filter, and grid links to /fotos/[slug]', () => {
    render(<AlbumsIndex result={populatedPage} />);

    expect(
      screen.getByRole('heading', { level: 1, name: "Foto's & Albums." }),
    ).toBeTruthy();
    expect(screen.getByText('Clubarchief · 2 albums')).toBeTruthy();
    expect(screen.getByText("20 foto's")).toBeTruthy();
    expect(screen.queryByText(/momenteel niet beschikbaar/i)).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Bekijk album' }).getAttribute('href'),
    ).toBe('/fotos/galawedstrijd-2026-1');
    expect(
      screen.getByRole('link', { name: 'Open album' }).getAttribute('href'),
    ).toBe('/fotos/clubfeest-2025-2');
    const allSeasonsTab = screen.getByRole('tab', {
      name: 'Alle seizoenen (2)',
    });
    expect(allSeasonsTab).toBeTruthy();
    expect(allSeasonsTab.className).toContain('ease-state-change');
    expect(allSeasonsTab.className).toContain('motion-reduce:transition-none');
    const seasonTabs = screen.getAllByRole('tab');
    const tabPanel = screen.getByRole('tabpanel');
    expect(tabPanel.getAttribute('aria-labelledby')).toBe(allSeasonsTab.id);
    seasonTabs.forEach((tab) => {
      expect(tab.getAttribute('aria-controls')).toBe(tabPanel.id);
    });
    const seasonTab = screen.getByRole('tab', { name: '2025-2026 (1)' });
    fireEvent.mouseDown(seasonTab);
    fireEvent.click(seasonTab);
    expect(tabPanel.getAttribute('aria-labelledby')).toBe(seasonTab.id);
    fireEvent.mouseDown(allSeasonsTab);
    fireEvent.click(allSeasonsTab);
    expect(tabPanel.getAttribute('aria-labelledby')).toBe(allSeasonsTab.id);

    const featuredCard = screen
      .getByRole('link', { name: 'Bekijk album' })
      .closest('[data-slot="card"]');
    expect(featuredCard?.className).toContain('hover:border-brand-outline');
    expect(featuredCard?.className).toContain('motion-reduce:transition-none');
  });

  it('renders empty state when no albums are published', () => {
    render(
      <AlbumsIndex
        result={{
          albums: [],
          page: 1,
          totalPages: 0,
          totalAlbums: 0,
          totalPhotos: 0,
          hasNextPage: false,
          hasPrevPage: false,
        }}
      />,
    );

    expect(
      screen.getByText('Er zijn nog geen fotoalbums gepubliceerd.'),
    ).toBeTruthy();
  });

  it('shows breadcrumbs for later album pages and excludes the first page', () => {
    const { rerender } = render(<AlbumsIndex result={populatedPage} />);
    expect(
      screen.queryByRole('navigation', { name: 'Navigatiepad' }),
    ).toBeNull();

    rerender(
      <AlbumsIndex
        result={{ ...populatedPage, page: 2, totalPages: 2, hasPrevPage: true }}
      />,
    );
    const breadcrumb = screen.getByRole('navigation', { name: 'Navigatiepad' });
    expect(
      within(breadcrumb)
        .getByRole('link', { name: "Foto's & Albums." })
        .getAttribute('href'),
    ).toBe('/fotos');
    expect(
      within(breadcrumb).getByText('Pagina 2').getAttribute('aria-current'),
    ).toBe('page');
  });

  it('omits filter tabs and tabpanel role when only one season exists', () => {
    render(
      <AlbumsIndex
        result={{
          ...populatedPage,
          albums: [populatedPage.albums[0]],
          totalAlbums: 1,
          totalPhotos: 12,
        }}
      />,
    );

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
  });
});
