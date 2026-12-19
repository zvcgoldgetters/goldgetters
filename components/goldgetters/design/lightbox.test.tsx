import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AlbumLightbox, type LightboxItem } from './lightbox';

const SAMPLE_ITEMS: LightboxItem[] = [
  { id: '1', src: '/api/media/file/one.webp', alt: 'Foto een' },
  { id: '2', src: '/api/media/file/two.webp', alt: 'Foto twee' },
];

function LightboxHarness() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  return (
    <div>
      <button type="button" onClick={() => setActiveIndex(0)}>
        Open galerij
      </button>
      <AlbumLightbox
        albumTitle="Testalbum"
        items={SAMPLE_ITEMS}
        activeIndex={activeIndex}
        onClose={() => setActiveIndex(null)}
        onChangeIndex={setActiveIndex}
      />
    </div>
  );
}

describe('AlbumLightbox focus management', () => {
  it('moves focus into the modal, traps Tab cycling, and restores focus on close', () => {
    render(<LightboxHarness />);
    const trigger = screen.getByRole('button', { name: 'Open galerij' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);

    const closeButton = screen.getByRole('button', { name: 'Sluit foto' });
    const nextButton = screen.getByRole('button', { name: 'Volgende' });
    expect(document.activeElement).toBe(closeButton);

    // Shift+Tab from first control wraps to last control inside dialog
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(nextButton);

    // Tab from last control wraps back to first control inside dialog
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);

    // ArrowRight navigates to the second photo
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('2 / 2')).toBeTruthy();

    // Escape closes the dialog and restores focus to the trigger button
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('constrains the dialog and portrait image height so header and footer controls stay visible', () => {
    render(<LightboxHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open galerij' }));

    const dialog = screen.getByRole('dialog');
    const panel = dialog.firstElementChild as HTMLElement;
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
  });
});
