import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MediaFrame } from './media-frame';
import { MediaSpotlight } from './media-spotlight';

describe('media loading hints', () => {
  it('sets eager high-priority loading on preloaded MediaFrame', () => {
    render(
      <MediaFrame
        image={{
          alt: 'Uitgelichte foto',
          src: '/api/media/file/hero-w960.webp',
        }}
        preload
        variant="featured"
      />,
    );

    const img = screen.getByRole('img', { name: 'Uitgelichte foto' });
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('fetchpriority')).toBe('high');
    // `unoptimized` Next.js images intentionally omit `sizes`/`srcset` in the DOM.
    expect(img.getAttribute('sizes')).toBeNull();
  });

  it('keeps below-the-fold MediaFrame images lazy without high fetch priority', () => {
    render(
      <MediaFrame
        image={{ alt: 'Albumfoto', src: '/api/media/file/photo-w960.webp' }}
        variant="thumbnail"
      />,
    );

    const img = screen.getByRole('img', { name: 'Albumfoto' });
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('fetchpriority')).toBeNull();
    expect(img.getAttribute('sizes')).toBeNull();
  });

  it('sets eager high-priority loading for preloaded MediaSpotlight and lazy for cards', () => {
    const { rerender } = render(
      <MediaSpotlight
        fallbackLabel="ZVC"
        image={{ alt: 'Nieuws hero', src: '/api/media/file/news-w960.webp' }}
        preload
      />,
    );

    const hero = screen.getByRole('img', { name: 'Nieuws hero' });
    expect(hero.getAttribute('loading')).toBe('eager');
    expect(hero.getAttribute('fetchpriority')).toBe('high');

    rerender(
      <MediaSpotlight
        fallbackLabel="ZVC"
        image={{ alt: 'Nieuws kaart', src: '/api/media/file/card-w960.webp' }}
        variant="card"
      />,
    );

    const card = screen.getByRole('img', { name: 'Nieuws kaart' });
    expect(card.getAttribute('loading')).toBe('lazy');
    expect(card.getAttribute('fetchpriority')).toBeNull();
  });
});
