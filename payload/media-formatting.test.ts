import { describe, expect, it } from 'vitest';
import { normalizePublicImage } from './media-formatting';

describe('normalizePublicImage', () => {
  it('returns a private-media route for the preferred image variant', () => {
    expect(
      normalizePublicImage(
        {
          id: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          mimeType: 'image/jpeg',
          alt: 'Team photo',
          sizes: { w960: { filename: 'team photo.jpg' } },
        },
        'Fallback',
      ),
    ).toEqual({
      src: '/api/media/file/team%20photo.jpg',
      alt: 'Team photo',
    });
  });

  it('preserves bounded Payload focal coordinates for crop positioning', () => {
    expect(
      normalizePublicImage(
        {
          id: 3,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          mimeType: 'image/jpeg',
          focalX: 44,
          focalY: 72,
          sizes: { w480: { filename: 'portrait.jpg' } },
        },
        'Player',
      ),
    ).toMatchObject({ focalX: 44, focalY: 72 });
  });

  it('falls back to the original text when an image variant is unavailable', () => {
    expect(
      normalizePublicImage(
        {
          id: 2,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          mimeType: 'image/png',
          alt: null,
          sizes: { w480: { filename: 'small.png' } },
        },
        'Player name',
      ),
    ).toEqual({
      src: '/api/media/file/small.png',
      alt: 'Player name',
    });
    expect(normalizePublicImage(2, 'Player name')).toBeNull();
  });
});
