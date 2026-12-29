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
});
