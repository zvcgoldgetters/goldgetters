'use client';

import type { ReactNode } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export type FilterTabOption<T extends string> = {
  value: T;
  label: ReactNode;
};

export type FilterButtonOption<T extends string> = FilterTabOption<T>;

const filterListClassName =
  'inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-brand-surface-subtle p-1';

const filterOptionClassName =
  'h-auto min-h-11 flex-none rounded-sm border border-transparent px-4 py-2 text-sm font-normal text-brand-copy transition-colors duration-150 ease-state-change hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus-visible:ring-0 motion-reduce:transition-none data-[state=active]:bg-brand-surface data-[state=active]:text-brand-ink data-[state=active]:shadow-xs dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-brand-surface dark:data-[state=active]:text-brand-ink';

export function FilterButtonGroup<T extends string>({
  ariaLabel,
  options,
  value,
  onValueChange,
}: {
  ariaLabel: string;
  options: FilterButtonOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
}) {
  return (
    <div aria-label={ariaLabel} className={filterListClassName} role="group">
      {options.map((option) => {
        const selected = option.value === value;

        return (
          <button
            aria-pressed={selected}
            className={filterOptionClassName}
            data-state={selected ? 'active' : 'inactive'}
            key={option.value}
            onClick={() => onValueChange(option.value)}
            type="button"
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

type FilterTabsProps<T extends string> = {
  ariaLabel: string;
  idPrefix: string;
  options: FilterTabOption<T>[];
  panelId?: string;
  getPanelId?: (value: T) => string;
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
  getPanelId,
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
        className={`${filterListClassName} group-data-[orientation=horizontal]/tabs:h-auto`}
      >
        {options.map((option) => (
          <TabsTrigger
            aria-controls={getPanelId?.(option.value) ?? panelId}
            className={filterOptionClassName}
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
