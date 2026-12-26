'use client';

import { SelectInput } from '@payloadcms/ui';
import type { OptionObject } from 'payload';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { FinanceSeasonOption } from '../finance/loadFinanceOverview';
import styles from './FinanceView.module.scss';

export function FinanceSeasonFilter({
  seasons,
  selectedSeasonId,
}: {
  seasons: FinanceSeasonOption[];
  selectedSeasonId: string | null;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const resolvedValue = selectedSeasonId ?? 'all';
  const [pendingValue, setPendingValue] = useState<string | null>(null);
  const value = pendingValue ?? resolvedValue;
  const isSubmitting = pendingValue !== null && pendingValue !== resolvedValue;

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setPendingValue(null);
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  const options: OptionObject[] = [
    { label: 'Alle seizoenen', value: 'all' },
    ...seasons.map((season) => ({ label: season.label, value: season.id })),
  ];

  const handleChange = (
    selected: { value?: unknown } | { value?: unknown }[],
  ) => {
    const nextOption = Array.isArray(selected) ? selected[0] : selected;
    const nextValue =
      typeof nextOption?.value === 'string' ? nextOption.value : 'all';
    flushSync(() => {
      setPendingValue(nextValue);
    });

    const form = formRef.current;
    if (!form) {
      return;
    }
    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit();
    } else {
      form.submit();
    }
  };

  return (
    <form
      aria-busy={isSubmitting}
      className={styles.seasonFilter}
      data-finance-filter
      method="get"
      ref={formRef}
    >
      <input name="season" type="hidden" value={value} />
      {/* SelectInputProps requires name; keep it empty so GET forms only emit the hidden season input even if Payload forwards name. */}
      <SelectInput
        className={styles.seasonSelect}
        id="finance-season"
        isClearable={false}
        label="Seizoen"
        name=""
        onChange={handleChange}
        options={options}
        path="season"
        value={value}
      />
      <span aria-live="polite" className={styles.seasonStatus} role="status">
        {isSubmitting ? 'Laden…' : ''}
      </span>
    </form>
  );
}
