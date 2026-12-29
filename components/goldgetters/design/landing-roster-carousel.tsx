'use client';

import {
  Children,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GoldgettersButton } from './button';

export function LandingRosterCarousel({
  children,
  headingId,
}: {
  children: ReactNode;
  headingId: string;
}) {
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const itemCount = Children.count(children);
  const [edges, setEdges] = useState({ previous: false, next: false });

  useEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }

    function updateEdges() {
      if (!list) {
        return;
      }
      const previous = list.scrollLeft > 1;
      const next = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
      setEdges((current) =>
        current.previous === previous && current.next === next
          ? current
          : { previous, next },
      );
    }

    updateEdges();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateEdges);
    observer?.observe(list);
    list.addEventListener('scroll', updateEdges, { passive: true });

    return () => {
      observer?.disconnect();
      list.removeEventListener('scroll', updateEdges);
    };
  }, [itemCount]);

  function move(direction: -1 | 1) {
    const list = listRef.current;
    if (!list || !(direction < 0 ? edges.previous : edges.next)) {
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

  return (
    <div className="min-w-0">
      {edges.previous || edges.next ? (
        <div className="mb-3 flex justify-end gap-2">
          <GoldgettersButton
            type="button"
            tone="icon"
            className="size-11 aria-disabled:opacity-40"
            aria-label="Vorige speler"
            aria-controls={listId}
            aria-disabled={!edges.previous}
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
            aria-disabled={!edges.next}
            onClick={() => move(1)}
          >
            <ChevronRight aria-hidden="true" />
          </GoldgettersButton>
        </div>
      ) : null}
      <ul
        ref={listRef}
        id={listId}
        role="list"
        aria-labelledby={headingId}
        tabIndex={edges.previous || edges.next ? 0 : undefined}
        className="relative grid min-w-0 snap-x snap-mandatory auto-cols-[100%] grid-flow-col gap-5 overflow-x-auto pb-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:auto-cols-[calc((100%_-_1.25rem)/2)] lg:auto-cols-[calc((100%_-_3.75rem)/4)]"
      >
        {Children.map(children, (item) => (
          <li className="grid min-w-0 snap-start">{item}</li>
        ))}
      </ul>
    </div>
  );
}
