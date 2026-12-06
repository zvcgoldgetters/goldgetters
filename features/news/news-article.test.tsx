import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NewsArticle } from './news-article';

describe('NewsArticle', () => {
  it('renders article title, formatted date, author name, back link, and body', () => {
    render(
      <NewsArticle
        article={{
          id: '1',
          title: 'Seizoensstart 2026',
          slug: 'seizoensstart-2026',
          publishedAt: '2026-01-10T12:00:00.000Z',
          authorName: 'Club Reporter',
          body: {
            root: {
              type: 'root',
              children: [
                {
                  type: 'paragraph',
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
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Seizoensstart 2026' }),
    ).toBeTruthy();
    expect(screen.getByText(/Club Reporter/)).toBeTruthy();
    expect(screen.getByText(/10 januari 2026/)).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: /Terug naar nieuws/ })
        .getAttribute('href'),
    ).toBe('/nieuws');
    expect(screen.getByText('Eerste training start snel.')).toBeTruthy();
  });

  it('omits date/author metadata when absent and handles invalid dates', () => {
    const { rerender } = render(
      <NewsArticle
        article={{
          id: '2',
          title: 'Zonder metadata',
          slug: 'zonder-metadata',
          publishedAt: null,
          authorName: null,
          body: null,
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Zonder metadata' }),
    ).toBeTruthy();

    rerender(
      <NewsArticle
        article={{
          id: '3',
          title: 'Alleen auteur',
          slug: 'alleen-auteur',
          publishedAt: 'not-a-date',
          authorName: 'Redactie',
          body: null,
        }}
      />,
    );

    expect(screen.getByText('Redactie')).toBeTruthy();
  });
});
