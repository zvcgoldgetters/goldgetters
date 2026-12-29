/* eslint-disable functional/immutable-data */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingRosterCarousel } from './landing-roster-carousel';

const DEFAULT_STEP_PX = 260;

function mockCarouselMetrics(
  list: HTMLUListElement,
  {
    clientWidth,
    scrollWidth,
    scrollLeft = 0,
    step = DEFAULT_STEP_PX,
  }: {
    clientWidth: number;
    scrollWidth: number;
    scrollLeft?: number;
    step?: number;
  },
) {
  Object.defineProperty(list, 'clientWidth', {
    configurable: true,
    value: clientWidth,
  });
  Object.defineProperty(list, 'scrollWidth', {
    configurable: true,
    value: scrollWidth,
  });
  Object.defineProperty(list, 'scrollLeft', {
    configurable: true,
    writable: true,
    value: scrollLeft,
  });
  Array.from(list.children).forEach((item, index) => {
    Object.defineProperty(item, 'offsetLeft', {
      configurable: true,
      value: index * step,
    });
  });
}

describe('LandingRosterCarousel', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  it('hides native scrollbar and uses high-contrast focus outline', () => {
    render(
      <>
        <h2 id="roster-heading">De kern van dit seizoen</h2>
        <LandingRosterCarousel headingId="roster-heading">
          <div>Speler 1</div>
          <div>Speler 2</div>
        </LandingRosterCarousel>
      </>,
    );

    const list = screen.getByRole('list', { name: 'De kern van dit seizoen' });
    expect(list.className).toContain('[scrollbar-width:none]');
    expect(list.className).toContain('[&::-webkit-scrollbar]:hidden');
    expect(list.className).toContain('focus-visible:outline-brand-ink');
  });

  it('shows controls and scrolls when items overflow, respecting reduced motion', () => {
    const scrollBy = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollBy', {
      configurable: true,
      value: scrollBy,
    });

    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    const { rerender } = render(
      <>
        <h2 id="roster-heading">De kern van dit seizoen</h2>
        <LandingRosterCarousel headingId="roster-heading">
          <div>Speler 1</div>
          <div>Speler 2</div>
          <div>Speler 3</div>
          <div>Speler 4</div>
          <div>Speler 5</div>
        </LandingRosterCarousel>
      </>,
    );

    const list = screen.getByRole<HTMLUListElement>('list', {
      name: 'De kern van dit seizoen',
    });
    mockCarouselMetrics(list, {
      clientWidth: 800,
      scrollWidth: 1300,
      scrollLeft: 0,
      step: DEFAULT_STEP_PX,
    });
    fireEvent.scroll(list);

    const prev = screen.getByRole('button', { name: 'Vorige speler' });
    const next = screen.getByRole('button', { name: 'Volgende speler' });
    expect(prev.getAttribute('aria-disabled')).toBe('true');
    expect(next.getAttribute('aria-disabled')).toBe('false');

    fireEvent.click(prev);
    expect(scrollBy).not.toHaveBeenCalled();

    fireEvent.click(next);
    expect(scrollBy).toHaveBeenCalledWith({
      left: DEFAULT_STEP_PX,
      behavior: 'instant',
    });

    rerender(
      <>
        <h2 id="roster-heading">De kern van dit seizoen</h2>
        <LandingRosterCarousel headingId="roster-heading">
          <div>Speler 1</div>
          <div>Speler 2</div>
          <div>Speler 3</div>
          <div>Speler 4</div>
          <div>Speler 5</div>
        </LandingRosterCarousel>
      </>,
    );
    mockCarouselMetrics(list, {
      clientWidth: 800,
      scrollWidth: 1300,
      scrollLeft: 500,
      step: DEFAULT_STEP_PX,
    });
    fireEvent.scroll(list);
    expect(prev.getAttribute('aria-disabled')).toBe('false');
    expect(next.getAttribute('aria-disabled')).toBe('true');
  });
});
