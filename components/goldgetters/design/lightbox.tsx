'use client';

import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { GoldgettersButton } from './button';
import { MonoText, DisplayTitle, BodyText } from './typography';

export type LightboxItem = {
  id: string;
  src: string;
  alt: string;
  caption?: string | null;
};

type AlbumLightboxProps = {
  albumTitle: string;
  items: LightboxItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function AlbumLightbox({
  albumTitle,
  items,
  activeIndex,
  onClose,
  onChangeIndex,
}: AlbumLightboxProps) {
  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;
  const current = isOpen ? items[activeIndex] : null;
  const total = items.length;
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus();

    return () => {
      if (previous?.isConnected) {
        previous.focus();
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || activeIndex === null) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowRight' && total > 1) {
        onChangeIndex((activeIndex + 1) % total);
      } else if (event.key === 'ArrowLeft' && total > 1) {
        onChangeIndex((activeIndex - 1 + total) % total);
      } else if (event.key === 'Tab') {
        const container = dialogRef.current;
        if (!container) {
          return;
        }
        const focusable = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusable.length === 0) {
          event.preventDefault();
          container.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !container.contains(active)) {
            event.preventDefault();
            last?.focus();
          }
        } else if (active === last || !container.contains(active)) {
          event.preventDefault();
          first?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, isOpen, onChangeIndex, onClose, total]);

  if (!isOpen || !current || activeIndex === null) {
    return null;
  }

  const handlePrev = () => {
    onChangeIndex((activeIndex - 1 + total) % total);
  };

  const handleNext = () => {
    onChangeIndex((activeIndex + 1) % total);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${albumTitle} foto ${activeIndex + 1} van ${total}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-[20px] border border-brand-border bg-brand-surface shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-brand-border px-6 py-4">
          <div className="min-w-0">
            <DisplayTitle size="detail">{albumTitle}</DisplayTitle>
          </div>
          <div className="flex items-center gap-3">
            <MonoText>
              {activeIndex + 1} / {total}
            </MonoText>
            <GoldgettersButton
              ref={closeButtonRef}
              type="button"
              tone="icon"
              aria-label="Sluit foto"
              onClick={onClose}
            >
              <X className="size-4" aria-hidden="true" />
            </GoldgettersButton>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-brand-surface-subtle">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current.src}
            alt={current.alt}
            className="max-h-[calc(100dvh-12rem)] w-auto max-w-full object-contain"
          />
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-t border-brand-border px-6 py-4">
          <GoldgettersButton
            type="button"
            tone="secondary"
            disabled={total <= 1}
            onClick={handlePrev}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Vorige
          </GoldgettersButton>
          <div className="min-w-0 flex-1 text-center">
            <BodyText size="detail" tone="muted">
              {current.caption || current.alt}
            </BodyText>
          </div>
          <GoldgettersButton
            type="button"
            tone="secondary"
            disabled={total <= 1}
            onClick={handleNext}
          >
            Volgende
            <ChevronRight className="size-4" aria-hidden="true" />
          </GoldgettersButton>
        </div>
      </div>
    </div>
  );
}
