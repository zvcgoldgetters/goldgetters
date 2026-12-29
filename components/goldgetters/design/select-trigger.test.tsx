import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Select, SelectValue } from '@/components/ui/select';
import { GoldgettersSelectTrigger } from './select-trigger';

describe('GoldgettersSelectTrigger mobile touch targets', () => {
  it('overrides default select height caps to maintain a 44px minimum height', () => {
    render(
      <Select defaultValue="all">
        <GoldgettersSelectTrigger aria-label="Kies seizoen">
          <SelectValue placeholder="Kies seizoen" />
        </GoldgettersSelectTrigger>
      </Select>,
    );

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    expect(trigger.className).toContain('min-h-11');
    expect(trigger.className).toContain('data-[size=default]:h-auto');
    expect(trigger.className).toContain('data-[size=sm]:h-auto');
  });
});
