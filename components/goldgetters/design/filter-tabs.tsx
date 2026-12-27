'use client';

import type { ReactNode } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export type FilterTabOption<T extends string> = {
  value: T;
  label: ReactNode;
};

type FilterTabsProps<T extends string> = {
  ariaLabel: string;
  options: FilterTabOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
};

export function FilterTabs<T extends string>({
  ariaLabel,
  options,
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
            className="flex-none rounded-sm px-4 py-1 text-sm font-normal text-brand-copy transition-colors duration-150 ease-state-change hover:text-brand-ink motion-reduce:transition-none data-[state=active]:bg-brand-surface data-[state=active]:text-brand-ink data-[state=active]:shadow-xs dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-brand-surface dark:data-[state=active]:text-brand-ink"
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
