import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NewsArticle } from './news-article';

describe('NewsArticle', () => {
  it('renders article title, metadata, breadcrumb, copy link, hero image, body, and related cards', () => {
    render(
      <NewsArticle
        article={{
          id: '1',
          title: 'Seizoensstart 2026',
          slug: 'seizoensstart-2026',
          publishedAt: '2026-01-10T12:00:00.000Z',
          authorName: 'Club Reporter',
          readingTimeMinutes: 2,
          image: {
            src: '/api/media/file/hero-w1600.webp',
            alt: 'futsal.jpg',
          },
          body: {
            root: {
              type: 'root',
              direction: null,
              format: '',
              indent: 0,
              version: 1,
              children: [
                {
                  type: 'paragraph',
                  version: 1,
                  children: [
                    {
                      type: 'text',
                      text: 'Eerste training start snel.',
                      format: 0,
                    },
                  ],
                },
              ],
            },
          },
        }}
        relatedArticles={[
          {
            id: '2',
            title: 'Bekerloting bekend',
            slug: 'bekerloting-bekend',
            publishedAt: '2026-01-05T12:00:00.000Z',
            excerpt: 'Onze volgende tegenstander is gekend.',
          },
        ]}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Seizoensstart 2026' }),
    ).toBeTruthy();
    expect(screen.getByText(/Club Reporter/)).toBeTruthy();
    expect(screen.getByText(/10 januari 2026/)).toBeTruthy();
    expect(screen.getByText('2 min leestijd')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Kopieer link/i })).toBeTruthy();
    expect(
      screen.getByRole('img', { name: 'futsal.jpg' }).getAttribute('src'),
    ).toBe('/api/media/file/hero-w1600.webp');
    expect(screen.queryByText('futsal.jpg')).toBeNull();
    expect(screen.queryByRole('img', { name: 'ZVC' })).toBeNull();
    const breadcrumb = screen.getByRole('navigation', { name: 'Navigatiepad' });
    expect(
      within(breadcrumb)
        .getByRole('link', { name: 'Nieuws & Verslagen.' })
        .getAttribute('href'),
    ).toBe('/nieuws');
    expect(
      within(breadcrumb)
        .getByText('Seizoensstart 2026')
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(breadcrumb.querySelector('[aria-current="page"]')?.tagName).toBe(
      'SPAN',
    );
    expect(screen.getByText('Eerste training start snel.')).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Lees ook' }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Bekerloting bekend' })
        .getAttribute('href'),
    ).toBe('/nieuws/bekerloting-bekend');
  });

  it('omits unavailable date and author metadata', () => {
    const { rerender } = render(
      <NewsArticle
        article={{
          id: '2',
          title: 'Zonder metadata',
          slug: 'zonder-metadata',
          publishedAt: null,
          authorName: null,
          readingTimeMinutes: 1,
          image: null,
          body: null,
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Zonder metadata' }),
    ).toBeTruthy();
    expect(screen.queryByText('ZVC Goldgetters')).toBeNull();

    rerender(
      <NewsArticle
        article={{
          id: '3',
          title: 'Alleen auteur',
          slug: 'alleen-auteur',
          publishedAt: 'not-a-date',
          authorName: 'Redactie',
          readingTimeMinutes: 1,
          image: null,
          body: null,
        }}
      />,
    );

    expect(screen.getByText('Door Redactie')).toBeTruthy();
  });
});
