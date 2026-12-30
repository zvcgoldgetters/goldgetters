'use client';

import {
  Children,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/components/ui/utils';
import { GoldgettersButton } from './button';

const PERCENT_SCALE = 100;
const MIN_THUMB_PERCENT = 18;
const DESKTOP_VISIBLE_CARDS = 4;

export function CardCarousel({
  children,
  headingId,
}: {
  children: ReactNode;
  headingId: string;
}) {
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const itemCount = Children.count(children);
  const [scrollState, setScrollState] = useState({
    previous: false,
    next: false,
    thumbPercent: 100,
    thumbOffsetPercent: 0,
  });

  useEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }

    function updateScrollState() {
      if (!list) {
        return;
      }
      const maxScroll = Math.max(0, list.scrollWidth - list.clientWidth);
      const previous = list.scrollLeft > 1;
      const next = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
      const rawThumb =
        list.scrollWidth > 0
          ? (list.clientWidth / list.scrollWidth) * PERCENT_SCALE
          : PERCENT_SCALE;
      const thumbPercent = Math.min(
        PERCENT_SCALE,
        Math.max(MIN_THUMB_PERCENT, Math.round(rawThumb)),
      );
      const progress =
        maxScroll > 0
          ? Math.min(1, Math.max(0, list.scrollLeft / maxScroll))
          : 0;
      const thumbOffsetPercent = Math.round(
        progress * (PERCENT_SCALE - thumbPercent),
      );

      setScrollState((current) =>
        current.previous === previous &&
        current.next === next &&
        current.thumbPercent === thumbPercent &&
        current.thumbOffsetPercent === thumbOffsetPercent
          ? current
          : { previous, next, thumbPercent, thumbOffsetPercent },
      );
    }

    updateScrollState();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateScrollState);
    observer?.observe(list);
    list.addEventListener('scroll', updateScrollState, { passive: true });

    return () => {
      observer?.disconnect();
      list.removeEventListener('scroll', updateScrollState);
    };
  }, [itemCount]);

  function move(direction: -1 | 1) {
    const list = listRef.current;
    if (!list || !(direction < 0 ? scrollState.previous : scrollState.next)) {
      return;
    }
    const first = list.children[0] as HTMLElement | undefined;
    const second = list.children[1] as HTMLElement | undefined;
    if (!first || !second) {
      return;
    }

    const step = second.offsetLeft - first.offsetLeft;
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    list.scrollBy({
      left: direction * step,
      behavior: reducedMotion ? 'instant' : 'smooth',
    });
  }

  const canScroll = scrollState.previous || scrollState.next;
  const thumbStyle = {
    '--carousel-thumb-width': `${scrollState.thumbPercent}%`,
    '--carousel-thumb-offset': `${scrollState.thumbOffsetPercent}%`,
  } as CSSProperties;

  return (
    <div className="min-w-0">
      {canScroll ? (
        <div className="mb-3 flex items-center justify-between gap-4">
          <div
            aria-hidden="true"
            className="h-1 max-w-44 flex-1 overflow-hidden rounded-full bg-brand-surface-subtle"
          >
            <div
              className="ml-[var(--carousel-thumb-offset)] h-full w-[var(--carousel-thumb-width)] rounded-full bg-brand-accent transition-[margin-left,width] duration-150 ease-state-change motion-reduce:transition-none"
              style={thumbStyle}
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <GoldgettersButton
              type="button"
              tone="icon"
              className="size-11 aria-disabled:opacity-40"
              aria-label="Vorige speler"
              aria-controls={listId}
              aria-disabled={!scrollState.previous}
              onClick={() => move(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </GoldgettersButton>
            <GoldgettersButton
              type="button"
              tone="icon"
              className="size-11 aria-disabled:opacity-40"
              aria-label="Volgende speler"
              aria-controls={listId}
              aria-disabled={!scrollState.next}
              onClick={() => move(1)}
            >
              <ChevronRight aria-hidden="true" />
            </GoldgettersButton>
          </div>
        </div>
      ) : null}
      {!canScroll && itemCount > DESKTOP_VISIBLE_CARDS ? (
        <div aria-hidden="true" className="mb-3 min-h-11" />
      ) : null}

      <div className="relative min-w-0">
        {scrollState.previous ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 [background-image:linear-gradient(to_right,var(--background),transparent)] sm:w-8"
          />
        ) : null}
        {scrollState.next ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 [background-image:linear-gradient(to_left,var(--background),transparent)] sm:w-8"
          />
        ) : null}
        <ul
          ref={listRef}
          id={listId}
          role="list"
          aria-labelledby={headingId}
          tabIndex={canScroll ? 0 : undefined}
          className={cn(
            'relative grid min-w-0 snap-x snap-mandatory auto-cols-[100%] grid-flow-col gap-5 overflow-x-auto pb-1',
            '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-ink',
            'sm:auto-cols-[calc((100%_-_1.25rem)/2)] lg:auto-cols-[calc((100%_-_3.75rem)/4)]',
          )}
        >
          {Children.map(children, (item) => (
            <li className="grid min-w-0 snap-start">{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
