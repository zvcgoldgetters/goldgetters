import React, { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AlbumLightbox, type LightboxItem } from './lightbox';

const SAMPLE_ITEMS: LightboxItem[] = [
  { id: '1', src: '/api/media/file/one.webp', alt: 'Foto een' },
  { id: '2', src: '/api/media/file/two.webp', alt: 'Foto twee' },
];

function LightboxHarness() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  return (
    <div>
      <button
        type="button"
        onClick={(event) => {
          setTrigger(event.currentTarget);
          setActiveIndex(0);
        }}
      >
        Open galerij
      </button>
      <AlbumLightbox
        albumTitle="Testalbum"
        items={SAMPLE_ITEMS}
        activeIndex={activeIndex}
        returnFocusTarget={trigger}
        onClose={() => setActiveIndex(null)}
        onChangeIndex={setActiveIndex}
      />
    </div>
  );
}

describe('AlbumLightbox focus management', () => {
  it('moves focus into the dialog, navigates photos, and restores focus on close', async () => {
    render(<LightboxHarness />);
    const trigger = screen.getByRole('button', { name: 'Open galerij' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);

    const closeButton = screen.getByRole('button', { name: 'Sluit foto' });
    expect(document.activeElement).toBe(closeButton);

    // ArrowRight navigates to the second photo
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('2 / 2')).toBeTruthy();

    // Escape closes the dialog and restores focus to the trigger button
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('navigates with the visible previous and next controls', () => {
    render(<LightboxHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open galerij' }));

    fireEvent.click(screen.getByRole('button', { name: 'Volgende' }));
    expect(screen.getByRole('img', { name: 'Foto twee' })).toBeTruthy();
    expect(screen.getByText('2 / 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Vorige' }));
    expect(screen.getByRole('img', { name: 'Foto een' })).toBeTruthy();
    expect(screen.getByText('1 / 2')).toBeTruthy();
  });

  it('constrains the dialog and portrait image height so header and footer controls stay visible', () => {
    render(<LightboxHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open galerij' }));

    const dialog = screen.getByRole('dialog');
    const panel = dialog;
    const header = screen
      .getByRole('button', { name: 'Sluit foto' })
      .closest('.border-b') as HTMLElement;
    const footer = screen
      .getByRole('button', { name: 'Volgende' })
      .closest('.border-t') as HTMLElement;
    const img = screen.getByRole('img', { name: 'Foto een' });

    expect(panel.className).toContain('max-h-[calc(100dvh-2rem)]');
    expect(header.className).toContain('shrink-0');
    expect(footer.className).toContain('shrink-0');
    expect(img.className).toContain('max-h-[calc(100dvh-12rem)]');
    expect(img.className).toContain('object-contain');
    expect(img.parentElement?.className).toContain('min-h-0');
    expect(img.parentElement?.className).toContain('flex-1');
    expect(
      screen.getByRole('button', { name: 'Sluit foto' }).className,
    ).toContain('size-11');
    expect(screen.getByRole('button', { name: 'Vorige' }).className).toContain(
      'min-h-11',
    );
    expect(
      screen.getByRole('button', { name: 'Volgende' }).className,
    ).toContain('min-h-11');
  });

  it('prevents long unbroken captions and header titles from overlapping controls on narrow viewports', () => {
    render(
      <AlbumLightbox
        albumTitle="Bowling met een zeer lange albumtitel voor mobiel"
        items={[
          {
            id: '1',
            src: '/api/media/file/one.webp',
            alt: 'SAM_1030_1.JPG',
            caption: 'SAM_1030_1.JPG',
          },
          {
            id: '2',
            src: '/api/media/file/two.webp',
            alt: 'Foto twee',
          },
        ]}
        activeIndex={0}
        returnFocusTarget={null}
        onClose={() => undefined}
        onChangeIndex={() => undefined}
      />,
    );

    const counter = screen.getByText('1 / 2');
    expect(counter.className).toContain('whitespace-nowrap');
    expect(counter.parentElement?.className).toContain('shrink-0');

    const title = screen.getByText(
      'Bowling met een zeer lange albumtitel voor mobiel',
      { selector: 'span' },
    );
    expect(title.className).toContain('truncate');

    const caption = screen.getByText('SAM_1030_1.JPG');
    expect(caption.className).toContain('wrap-anywhere');
    expect(caption.className).toContain('line-clamp-2');
    const captionWrapper = caption.parentElement as HTMLElement;
    expect(captionWrapper.className).toContain('order-first');
    expect(captionWrapper.className).toContain('w-full');
    expect(captionWrapper.className).toContain('min-w-0');
    expect(captionWrapper.className).toContain('overflow-hidden');
    expect(captionWrapper.className).toContain('sm:order-none');
    expect(captionWrapper.className).toContain('sm:flex-1');

    const prevButton = screen.getByRole('button', { name: 'Vorige' });
    const nextButton = screen.getByRole('button', { name: 'Volgende' });
    expect(prevButton.className).toContain('shrink-0');
    expect(nextButton.className).toContain('shrink-0');
    expect(prevButton.className).toContain('px-4');
    expect(nextButton.className).toContain('px-4');
    const footer = prevButton.closest('.border-t') as HTMLElement;
    expect(footer.className).toContain('flex-wrap');
    expect(footer.className).toContain('sm:flex-nowrap');
  });
});
