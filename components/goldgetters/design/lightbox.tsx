'use client';

import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { GoldgettersButton } from './button';
import { MonoText, DisplayTitle, BodyText } from './typography';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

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
  returnFocusTarget: HTMLElement | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
};

export function AlbumLightbox({
  albumTitle,
  items,
  activeIndex,
  returnFocusTarget,
  onClose,
  onChangeIndex,
}: AlbumLightboxProps) {
  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;
  const currentIndex = activeIndex ?? 0;
  const current = items[currentIndex] ?? null;
  const total = items.length;

  useEffect(() => {
    if (!isOpen || activeIndex === null || total <= 1) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        onChangeIndex((activeIndex + 1) % total);
      } else if (event.key === 'ArrowLeft') {
        onChangeIndex((activeIndex - 1 + total) % total);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, isOpen, onChangeIndex, total]);

  const handlePrev = () => {
    if (activeIndex === null) {
      return;
    }
    onChangeIndex((activeIndex - 1 + total) % total);
  };

  const handleNext = () => {
    if (activeIndex === null) {
      return;
    }
    onChangeIndex((activeIndex + 1) % total);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      {current ? (
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusTarget?.focus();
          }}
          className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl flex-col gap-0 overflow-hidden rounded-[20px] border-brand-border bg-brand-surface p-0 shadow-lg"
        >
          <DialogTitle className="sr-only">{albumTitle}</DialogTitle>
          <DialogDescription className="sr-only">
            Foto {currentIndex + 1} van {total}
          </DialogDescription>
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-brand-border px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
            <div className="min-w-0 flex-1 overflow-hidden">
              <DisplayTitle asChild size="detail" className="truncate">
                <span>{albumTitle}</span>
              </DisplayTitle>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <MonoText className="whitespace-nowrap">
                {currentIndex + 1} / {total}
              </MonoText>
              <GoldgettersButton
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

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-brand-border px-4 py-3 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-4">
            <GoldgettersButton
              type="button"
              tone="secondary"
              disabled={total <= 1}
              onClick={handlePrev}
              className="shrink-0 px-4 sm:px-6"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              Vorige
            </GoldgettersButton>
            <div className="order-first w-full min-w-0 overflow-hidden text-center sm:order-none sm:w-auto sm:flex-1">
              <BodyText
                size="detail"
                tone="muted"
                clamp="two"
                className="break-words wrap-anywhere"
              >
                {current.caption || current.alt}
              </BodyText>
            </div>
            <GoldgettersButton
              type="button"
              tone="secondary"
              disabled={total <= 1}
              onClick={handleNext}
              className="shrink-0 px-4 sm:px-6"
            >
              Volgende
              <ChevronRight className="size-4" aria-hidden="true" />
            </GoldgettersButton>
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
