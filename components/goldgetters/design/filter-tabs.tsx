'use client';

import type { ReactNode } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export type FilterTabOption<T extends string> = {
  value: T;
  label: ReactNode;
};

type FilterTabsProps<T extends string> = {
  ariaLabel: string;
  idPrefix: string;
  options: FilterTabOption<T>[];
  panelId: string;
  value: T;
  onValueChange: (value: T) => void;
};

export function getFilterTabId(idPrefix: string, value: string): string {
  const safeValue = encodeURIComponent(value).replace(/%/g, '_');
  return `${idPrefix}-tab-${safeValue}`;
}

export function FilterTabs<T extends string>({
  ariaLabel,
  idPrefix,
  options,
  panelId,
  value,
  onValueChange,
}: FilterTabsProps<T>) {
  return (
    <Tabs
      onValueChange={(nextValue) => onValueChange(nextValue as T)}
      value={value}
    >
      <TabsList
        aria-label={ariaLabel}
        className="inline-flex max-w-full flex-wrap group-data-[orientation=horizontal]/tabs:h-auto items-center gap-1 rounded-lg bg-brand-surface-subtle p-1"
      >
        {options.map((option) => (
          <TabsTrigger
            aria-controls={panelId}
            className="flex-none rounded-sm px-4 py-1 text-sm font-normal text-brand-copy transition-colors duration-150 ease-state-change hover:text-brand-ink motion-reduce:transition-none data-[state=active]:bg-brand-surface data-[state=active]:text-brand-ink data-[state=active]:shadow-xs dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-brand-surface dark:data-[state=active]:text-brand-ink"
            id={getFilterTabId(idPrefix, option.value)}
            key={option.value}
            value={option.value}
          >
            {option.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

export function FilterTabPanel({
  children,
  focusable = false,
  id,
  labelledBy,
}: {
  children: ReactNode;
  focusable?: boolean;
  id: string;
  labelledBy: string;
}) {
  return (
    <div
      aria-labelledby={labelledBy}
      className="focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-primary"
      id={id}
      role="tabpanel"
      tabIndex={focusable ? 0 : undefined}
    >
      {children}
    </div>
  );
}
