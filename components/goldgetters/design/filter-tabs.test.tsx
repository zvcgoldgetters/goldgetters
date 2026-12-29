import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FilterButtonGroup, FilterTabs } from './filter-tabs';

const OPTION_COUNT = 2;

describe('Filter controls mobile touch targets', () => {
  it('gives FilterButtonGroup buttons at least 44px height and focus outlines', () => {
    render(
      <FilterButtonGroup
        ariaLabel="Filter opties"
        options={[
          { value: 'all', label: 'Alles' },
          { value: 'active', label: 'Actief' },
        ]}
        value="all"
        onValueChange={vi.fn()}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(OPTION_COUNT);
    buttons.forEach((button) => {
      expect(button.className).toContain('min-h-11');
      expect(button.className).toContain('focus-visible:outline-2');
    });
  });

  it('gives FilterTabs triggers at least 44px height', () => {
    render(
      <FilterTabs
        ariaLabel="Categorieën"
        idPrefix="cat"
        options={[
          { value: 'all', label: 'Alles' },
          { value: 'cup', label: 'Beker' },
        ]}
        panelId="cat-panel"
        value="all"
        onValueChange={vi.fn()}
      />,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(OPTION_COUNT);
    tabs.forEach((tab) => {
      expect(tab.className).toContain('min-h-11');
      expect(tab.className).toContain('h-auto');
    });
  });
});
