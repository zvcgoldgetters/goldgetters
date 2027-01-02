import type { ReactNode } from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import type { AdminViewServerProps } from 'payload';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatEuroAmount,
  type FinanceCategoryTotal,
  type FinanceTotals,
} from '../../lib/finance';
import {
  loadFinanceOverview,
  type FinanceOverviewData,
  type FinanceOverviewResult,
} from '../finance/loadFinanceOverview';
import { BalanceTooltip } from './FinanceCharts';
import { FinanceOverviewView, FinanceView } from './FinanceView';

vi.mock('@payloadcms/next/templates', () => ({
  DefaultTemplate: ({
    children,
    viewType,
    visibleEntities,
  }: {
    children?: ReactNode;
    viewType?: string;
    visibleEntities?: { collections: string[]; globals: string[] };
  }) => (
    <div
      data-collections={visibleEntities?.collections.join(',')}
      data-globals={visibleEntities?.globals.join(',')}
      data-testid="default-template"
      data-view-type={viewType}
    >
      {children}
    </div>
  ),
}));

vi.mock('@payloadcms/ui', () => ({
  Banner: ({ children, type }: { children: ReactNode; type?: string }) => (
    <div data-banner-type={type} role="alert">
      {children}
    </div>
  ),
  Button: ({
    'aria-label': ariaLabel,
    buttonStyle,
    children,
    icon,
    margin,
    size,
    to,
    type,
  }: {
    'aria-label'?: string;
    buttonStyle?: string;
    children: ReactNode;
    icon?: string;
    margin?: boolean;
    size?: string;
    to?: string;
    type?: 'button' | 'submit';
  }) =>
    to === undefined ? (
      <button
        aria-label={ariaLabel}
        data-button-style={buttonStyle}
        data-icon={icon}
        data-margin={margin === false ? 'false' : 'true'}
        data-size={size}
        type={type ?? 'button'}
      >
        {children}
      </button>
    ) : (
      <a
        aria-label={ariaLabel}
        data-button-style={buttonStyle}
        data-icon={icon}
        data-margin={margin === false ? 'false' : 'true'}
        data-size={size}
        href={to}
      >
        {children}
      </a>
    ),
  Gutter: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Pill: ({
    children,
    pillStyle,
  }: {
    children: ReactNode;
    pillStyle?: string;
  }) => <span data-pill-style={pillStyle}>{children}</span>,
  SelectInput: ({
    className,
    id,
    label,
    name,
    onChange,
    options,
    value,
  }: {
    className?: string;
    id?: string;
    label?: string;
    name?: string;
    onChange?: (option: { label: string; value: string } | null) => void;
    options?: { label: string; value: string }[];
    value?: string;
  }) => (
    <div className={className}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      <select
        id={id}
        name={name}
        onChange={(event) => {
          const next =
            options?.find((opt) => opt.value === event.currentTarget.value) ??
            null;
          onChange?.(next);
        }}
        value={value}
      >
        {options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  ),
  Table: ({
    columns,
    data,
  }: {
    columns?: {
      accessor: string;
      Heading: ReactNode;
      renderedCells: ReactNode[];
    }[];
    data: Record<string, unknown>[];
  }) => (
    <table>
      <thead>
        <tr>
          {columns?.map((column) => (
            <th key={column.accessor}>{column.Heading}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((row, rowIndex) => (
          <tr
            key={
              typeof row.id === 'string' || typeof row.id === 'number'
                ? row.id
                : rowIndex
            }
          >
            {columns?.map((column) => (
              <td key={column.accessor}>{column.renderedCells[rowIndex]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));

vi.mock('../finance/loadFinanceOverview', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    loadFinanceOverview: vi.fn(),
  };
});

const baseTotals: FinanceTotals = {
  bookingCount: 5,
  cancelledCount: 1,
  expensesPaid: 40.1,
  incomeReceived: 150.3,
  openCount: 2,
  openPayable: 22.25,
  openReceivable: 50.5,
  paidCount: 3,
  undatedCount: 1,
};

const categoryTotal = (
  category: string,
  overrides: Partial<FinanceCategoryTotal> = {},
): FinanceCategoryTotal => ({
  category,
  ...baseTotals,
  ...overrides,
});

const okData: FinanceOverviewData = {
  seasons: [
    { id: '10', label: '2025-2026', period: '2025-2026' },
    { id: '11', label: '2026-2027', period: '2026-2027' },
  ],
  canManageFinance: true,
  selectedSeasonId: '11',
  overview: {
    balance: { opening: 231.74, paid: 224.59, projected: 230 },
    balanceOmissions: { unassignedCount: 0, unparsedSeasonCount: 0 },
    totals: baseTotals,
    categories: [
      categoryTotal('Lidgeld', {
        bookingCount: 3,
        paidCount: 2,
        openCount: 1,
        undatedCount: 0,
        openReceivable: 50.5,
        openPayable: 0,
      }),
      categoryTotal('Zaalhuur', {
        bookingCount: 2,
        paidCount: 1,
        openCount: 1,
        cancelledCount: 1,
        incomeReceived: 0,
        expensesPaid: 40.1,
        openReceivable: 0,
        openPayable: 22.25,
        undatedCount: 1,
      }),
    ],
    charts: {
      expenses: {
        items: [{ amount: 40.1, category: 'Zaalhuur', percentage: 100 }],
        total: 40.1,
      },
      income: {
        items: [{ amount: 150.3, category: 'Lidgeld', percentage: 100 }],
        total: 150.3,
      },
    },
    ledger: [
      {
        id: 103,
        amount: -40.1,
        category: 'Zaalhuur',
        date: '2026-02-10',
        match: null,
        note: null,
        player: null,
        seasonId: '11',
        status: 'cancelled',
      },
      {
        id: 102,
        amount: 50.5,
        category: 'Sponsoring',
        date: '2026-02-01',
        match: 'ZVC Goldgetters - FC Test',
        matchId: 57,
        note: 'Factuur 2',
        player: null,
        seasonId: '11',
        status: 'planned',
      },
      {
        id: 101,
        amount: 100,
        category: 'Lidgeld',
        date: '2026-01-15',
        match: null,
        note: 'Contributie',
        player: 'Jan Peeters',
        playerId: 42,
        seasonId: '11',
        status: 'paid',
      },
      {
        id: 104,
        amount: 10,
        category: 'Divers',
        date: null,
        match: null,
        note: null,
        player: null,
        seasonId: '11',
        status: 'open',
      },
    ],
    openPayments: [
      {
        id: 5,
        amount: 50,
        category: 'Sponsoring',
        date: '2026-02-01',
        note: 'Factuur 2',
        status: 'planned',
      },
      {
        id: 7,
        amount: -12.25,
        category: 'Zaalhuur',
        date: null,
        note: null,
        status: 'confirmed',
      },
    ],
  },
};

const okResult: FinanceOverviewResult = {
  status: 'ok',
  data: okData,
};

const emptyData: FinanceOverviewData = {
  seasons: [],
  canManageFinance: true,
  selectedSeasonId: null,
  overview: {
    balance: { opening: 0, paid: 0, projected: 0 },
    balanceOmissions: { unassignedCount: 0, unparsedSeasonCount: 0 },
    totals: {
      bookingCount: 0,
      cancelledCount: 0,
      expensesPaid: 0,
      incomeReceived: 0,
      openCount: 0,
      openPayable: 0,
      openReceivable: 0,
      paidCount: 0,
      undatedCount: 0,
    },
    categories: [],
    charts: {
      expenses: { items: [], total: 0 },
      income: { items: [], total: 0 },
    },
    ledger: [],
    openPayments: [],
  },
};

const emptyResult: FinanceOverviewResult = {
  status: 'ok',
  data: emptyData,
};

type TemplateProps = Parameters<typeof FinanceOverviewView>[0]['template'];

const req = {
  user: { id: 7 },
} as unknown as AdminViewServerProps['initPageResult']['req'];
const payload = {
  config: { routes: { admin: '/admin' } },
} as unknown as AdminViewServerProps['payload'];
const template = {
  i18n: {},
  initPageResult: {
    locale: undefined,
    permissions: { canAccessAdmin: true },
    req,
    visibleEntities: {
      collections: ['bookings', 'seasons', 'players', 'matches'],
      globals: ['club-settings'],
    },
  },
  locale: undefined,
  params: undefined,
  payload,
  searchParams: {},
  user: undefined,
  viewActions: undefined,
} as unknown as TemplateProps;

const viewProps = {
  ...template,
  searchParams: { season: ['11', '9'] },
} as unknown as AdminViewServerProps;

const normalized = (value: string | null | undefined): string =>
  (value ?? '').replace(/\u00a0/g, ' ');

const mockLoadFinanceOverview = vi.mocked(loadFinanceOverview);

afterEach(cleanup);

beforeEach(() => {
  mockLoadFinanceOverview.mockReset();
});

describe('FinanceView', () => {
  // eslint-disable-next-line complexity
  it('loads the selected season and renders the finance overview', async () => {
    mockLoadFinanceOverview.mockResolvedValue(okResult);

    const { container } = render(await FinanceView(viewProps));

    expect(mockLoadFinanceOverview).toHaveBeenCalledWith({
      payload,
      req,
      seasonParam: '11',
    });

    const templateElement = screen.getByTestId('default-template');
    expect(templateElement.getAttribute('data-view-type')).toBe('finance');
    expect(templateElement.getAttribute('data-collections')).toBe(
      'bookings,seasons,players,matches',
    );
    expect(templateElement.getAttribute('data-globals')).toBe('club-settings');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Financiën' }),
    ).toBeTruthy();
    const newBookingLink = screen.getByRole('link', {
      name: 'Nieuwe boeking',
    });
    expect(newBookingLink.getAttribute('href')).toBe(
      '/admin/collections/bookings/create',
    );
    expect(newBookingLink.getAttribute('data-button-style')).toBe('primary');
    expect(newBookingLink.getAttribute('data-margin')).toBe('false');
    expect(newBookingLink.getAttribute('data-icon')).toBe('plus');
    const bookingsLink = screen.getByRole('link', {
      name: 'Bekijk boekingen',
    });
    expect(bookingsLink.getAttribute('href')).toBe(
      '/admin/collections/bookings',
    );
    expect(bookingsLink.getAttribute('data-button-style')).toBe('secondary');
    expect(bookingsLink.getAttribute('data-margin')).toBe('false');

    const seasonSelect = screen.getByLabelText('Seizoen');
    if (!(seasonSelect instanceof HTMLSelectElement)) {
      throw new Error('Expected season filter to be a select element');
    }
    const seasonSelectElement = seasonSelect;
    expect(seasonSelectElement.value).toBe('11');
    expect(seasonSelect.closest('form')?.getAttribute('method')).toBe('get');
    seasonSelectElement.focus();
    expect(document.activeElement).toBe(seasonSelect);
    expect(
      Array.from(seasonSelectElement.options).map(
        (option) => option.textContent,
      ),
    ).toEqual(['Alle seizoenen', '2025-2026', '2026-2027']);
    expect(screen.queryByRole('button', { name: 'Toepassen' })).toBeNull();

    const seasonForm = seasonSelect.closest('form') as HTMLFormElement;
    expect(new FormData(seasonForm).has('season-select')).toBe(false);
    expect(new FormData(seasonForm).getAll('season')).toEqual(['11']);
    const hiddenSeasonInput = seasonForm.querySelector(
      'input[name="season"]',
    ) as HTMLInputElement;
    // Simulate a diverged DOM value before change so flushSync proves .value updates synchronously.
    Reflect.set(hiddenSeasonInput, 'value', 'stale');
    expect(hiddenSeasonInput.value).toBe('stale');
    const submitSpy = vi.fn((event: Event) => {
      event.preventDefault();
      return new FormData(seasonForm).get('season');
    });
    seasonForm.addEventListener('submit', submitSpy);
    fireEvent.change(seasonSelect, { target: { value: 'all' } });
    expect(seasonSelectElement.value).toBe('all');
    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(submitSpy).toHaveReturnedWith('all');
    expect(screen.getByRole('status').textContent).toBe('Laden…');
    expect(seasonForm.getAttribute('aria-busy')).toBe('true');

    const bfcacheEvent = Object.assign(new Event('pageshow'), {
      persisted: true,
    });
    fireEvent(window, bfcacheEvent);
    expect(screen.getByRole('status').textContent).toBe('');
    expect(seasonForm.getAttribute('aria-busy')).toBe('false');
    seasonForm.removeEventListener('submit', submitSpy);

    const statValue = (key: string): string =>
      normalized(
        container.querySelector(`[data-finance-stat="${key}"] dd`)?.textContent,
      );
    expect(statValue('income')).toBe(normalized(formatEuroAmount(150.3)));
    expect(statValue('expenses')).toBe(normalized(formatEuroAmount(40.1)));
    expect(statValue('open-receivable')).toBe(
      normalized(formatEuroAmount(50.5)),
    );
    expect(statValue('open-payable')).toBe(normalized(formatEuroAmount(22.25)));
    expect(container.textContent).toContain(
      'Bedragen volgen de boekingsstatus en geplande datums, niet bevestigde banktransacties.',
    );
    expect(
      screen.getByRole('heading', { name: 'Stand van de rekening' }),
    ).toBeTruthy();
    expect(screen.getByText('Dagsaldi als tabel')).toBeTruthy();
    const balanceRegion = screen.getByRole('region', {
      name: 'Dagsaldi, scrolbare tabel',
    });
    expect(balanceRegion.getAttribute('tabindex')).toBe('0');
    expect(balanceRegion.querySelector('.table table')).not.toBeNull();
    const balanceChart = container.querySelector(
      '[data-finance-chart="balance"]',
    ) as HTMLElement;
    expect(
      normalized(
        within(balanceChart).getByRole('img').getAttribute('aria-label'),
      ),
    ).toContain('Stand van de rekening:');
    expect(statValue('opening-balance')).toBe(
      normalized(formatEuroAmount(231.74)),
    );
    expect(statValue('paid-balance')).toBe(
      normalized(formatEuroAmount(224.59)),
    );
    expect(statValue('projected-balance')).toBe(
      normalized(formatEuroAmount(230)),
    );
    const counts = normalized(
      container.querySelector('[data-finance-counts]')?.textContent,
    );
    expect(counts).toContain('Betaald: 3');
    expect(counts).toContain('Open: 2');
    expect(counts).toContain('Zonder datum: 1');
    expect(counts).toContain('Geannuleerd: 1');

    expect(
      container.querySelector('[data-finance-chart="balance"]'),
    ).toBeTruthy();

    const incomeChart = container.querySelector(
      '[data-finance-chart="income"]',
    ) as HTMLElement | null;
    const expensesChart = container.querySelector(
      '[data-finance-chart="expenses"]',
    ) as HTMLElement | null;
    expect(incomeChart).not.toBeNull();
    expect(expensesChart).not.toBeNull();
    if (incomeChart === null || expensesChart === null) {
      throw new Error('Expected category charts');
    }
    expect(
      within(incomeChart).getByRole('heading', { level: 3, name: 'Inkomsten' }),
    ).toBeTruthy();
    expect(
      normalized(
        within(incomeChart).getByRole('img').getAttribute('aria-label'),
      ),
    ).toBe(
      `Inkomsten: Lidgeld ${normalized(formatEuroAmount(150.3))}. Totaal ${normalized(formatEuroAmount(150.3))}.`,
    );
    const incomeLegend = normalized(
      within(incomeChart).getByRole('list', { name: 'Inkomsten per categorie' })
        .textContent,
    );
    expect(incomeLegend).toContain('Lidgeld');
    expect(incomeLegend).toContain(normalized(formatEuroAmount(150.3)));
    expect(incomeLegend).toContain('(100%)');
    expect(
      within(expensesChart).getByRole('heading', {
        level: 3,
        name: 'Uitgaven',
      }),
    ).toBeTruthy();
    expect(
      normalized(
        within(expensesChart).getByRole('img').getAttribute('aria-label'),
      ),
    ).toBe(
      `Uitgaven: Zaalhuur ${normalized(formatEuroAmount(40.1))}. Totaal ${normalized(formatEuroAmount(40.1))}.`,
    );
    const expensesLegend = normalized(
      within(expensesChart).getByRole('list', {
        name: 'Uitgaven per categorie',
      }).textContent,
    );
    expect(expensesLegend).toContain('Zaalhuur');
    expect(expensesLegend).toContain(normalized(formatEuroAmount(40.1)));
    expect(expensesLegend).toContain('(100%)');

    const categoryTable = within(
      screen.getByRole('region', {
        name: 'Per categorie, scrolbare tabel',
      }),
    ).getByRole('table');
    expect(
      within(categoryTable)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual([
      'Categorie',
      'Inkomsten (boekingen als betaald gemarkeerd)',
      'Uitgaven (boekingen als betaald gemarkeerd)',
      'Open te ontvangen (boekingen)',
      'Open te betalen (boekingen)',
      'Boekingen',
    ]);
    const categoryRows = within(categoryTable).getAllByRole('row');
    expect(categoryRows).toHaveLength(3);
    expect(normalized(categoryRows[1]?.textContent)).toContain('Lidgeld');
    expect(normalized(categoryRows[1]?.textContent)).toContain('3');
    expect(normalized(categoryRows[2]?.textContent)).toContain('Zaalhuur');

    const openTable = within(
      screen.getByRole('region', {
        name: 'Openstaande betalingen, scrolbare tabel',
      }),
    ).getByRole('table');
    expect(
      within(openTable)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual([
      'Categorie',
      'Datum',
      'Status',
      'Richting',
      'Bedrag',
      'Notitie',
    ]);
    const openRows = within(openTable).getAllByRole('row');
    expect(openRows).toHaveLength(3);
    expect(normalized(openRows[1]?.textContent)).toContain('Sponsoring');
    expect(normalized(openRows[1]?.textContent)).toContain('01/02/2026');
    expect(normalized(openRows[1]?.textContent)).toContain('Gepland');
    expect(normalized(openRows[1]?.textContent)).toContain('Te ontvangen');
    expect(normalized(openRows[1]?.textContent)).toContain('Factuur 2');
    expect(normalized(openRows[2]?.textContent)).toContain('Zaalhuur');
    expect(normalized(openRows[2]?.textContent)).toContain('Geen datum');
    expect(normalized(openRows[2]?.textContent)).toContain('Bevestigd');
    expect(normalized(openRows[2]?.textContent)).toContain('Te betalen');
    expect(normalized(openRows[2]?.textContent)).toContain('—');

    const pills = within(openTable).getAllByText(/Gepland|Bevestigd/);
    expect(pills.map((pill) => pill.getAttribute('data-pill-style'))).toEqual([
      'light',
      'warning',
    ]);

    const ledgerTable = within(
      screen.getByRole('region', { name: 'Boekingen, scrolbare tabel' }),
    ).getByRole('table');
    expect(
      within(ledgerTable)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual([
      'Datum',
      'Categorie',
      'Speler',
      'Wedstrijd',
      'Notitie',
      'Status',
      'Bedrag',
      'Acties',
    ]);
    const ledgerRows = within(ledgerTable).getAllByRole('row');
    expect(
      within(ledgerTable)
        .getByRole('link', { name: 'Jan Peeters' })
        .getAttribute('href'),
    ).toBe('/admin/collections/players/42');
    expect(
      within(ledgerTable)
        .getByRole('link', { name: 'ZVC Goldgetters - FC Test' })
        .getAttribute('href'),
    ).toBe('/admin/collections/matches/57');
    expect(ledgerRows).toHaveLength(5);
    expect(normalized(ledgerRows[1]?.textContent)).toContain('10/02/2026');
    expect(normalized(ledgerRows[1]?.textContent)).toContain('Zaalhuur');
    expect(normalized(ledgerRows[1]?.textContent)).toContain('Geannuleerd');
    expect(normalized(ledgerRows[1]?.textContent)).toContain('—');
    expect(
      within(ledgerRows[1] as HTMLElement)
        .getByText('Geannuleerd')
        .getAttribute('data-pill-style'),
    ).toBe('error');
    const cancelledEdit = within(ledgerRows[1] as HTMLElement).getByRole(
      'link',
      { name: 'Boeking Zaalhuur van 10/02/2026 bewerken' },
    );
    expect(cancelledEdit.getAttribute('href')).toBe(
      '/admin/collections/bookings/103',
    );
    expect(cancelledEdit.getAttribute('data-margin')).toBe('false');
    expect(cancelledEdit.getAttribute('data-icon')).toBe('edit');

    expect(normalized(ledgerRows[2]?.textContent)).toContain('01/02/2026');
    expect(normalized(ledgerRows[2]?.textContent)).toContain('Sponsoring');
    expect(normalized(ledgerRows[2]?.textContent)).toContain('Factuur 2');
    expect(normalized(ledgerRows[2]?.textContent)).toContain('Gepland');
    expect(
      within(ledgerRows[2] as HTMLElement)
        .getByText('Gepland')
        .getAttribute('data-pill-style'),
    ).toBe('light');
    expect(
      within(ledgerRows[2] as HTMLElement)
        .getByRole('link', {
          name: 'Boeking Sponsoring van 01/02/2026 bewerken',
        })
        .getAttribute('href'),
    ).toBe('/admin/collections/bookings/102');

    expect(normalized(ledgerRows[3]?.textContent)).toContain('15/01/2026');
    expect(normalized(ledgerRows[3]?.textContent)).toContain('Lidgeld');
    expect(normalized(ledgerRows[3]?.textContent)).toContain('Contributie');
    expect(normalized(ledgerRows[3]?.textContent)).toContain('Betaald');
    expect(normalized(ledgerRows[3]?.textContent)).toContain(
      normalized(formatEuroAmount(100)),
    );
    expect(
      within(ledgerRows[3] as HTMLElement)
        .getByText('Betaald')
        .getAttribute('data-pill-style'),
    ).toBe('success');
    expect(
      within(ledgerRows[3] as HTMLElement)
        .getByRole('link', { name: 'Boeking Lidgeld van 15/01/2026 bewerken' })
        .getAttribute('href'),
    ).toBe('/admin/collections/bookings/101');

    expect(normalized(ledgerRows[4]?.textContent)).toContain('Geen datum');
    expect(normalized(ledgerRows[4]?.textContent)).toContain('Divers');
    expect(normalized(ledgerRows[4]?.textContent)).toContain('Open');
    expect(normalized(ledgerRows[4]?.textContent)).toContain(
      normalized(formatEuroAmount(10)),
    );
    expect(
      within(ledgerRows[4] as HTMLElement)
        .getByText('Open')
        .getAttribute('data-pill-style'),
    ).toBe('light');
    expect(
      within(ledgerRows[4] as HTMLElement)
        .getByRole('link', { name: 'Boeking Divers van Geen datum bewerken' })
        .getAttribute('href'),
    ).toBe('/admin/collections/bookings/104');
  });

  it('labels ledger seasons when all seasons are selected', () => {
    const allSeasonsResult: FinanceOverviewResult = {
      status: 'ok',
      data: {
        ...okData,
        canManageFinance: true,
        selectedSeasonId: null,
        overview: {
          ...okData.overview,
          charts: {
            ...okData.overview.charts,
          },
          ledger: [
            {
              id: 201,
              amount: 100,
              category: 'Lidgeld',
              date: '2026-01-15',
              match: null,
              note: 'Contributie',
              player: 'Jan Peeters',
              seasonId: '10',
              status: 'paid',
            },
            {
              id: 202,
              amount: 50.5,
              category: 'Sponsoring',
              date: '2026-02-01',
              match: 'ZVC Goldgetters - FC Test',
              note: 'Factuur 2',
              player: null,
              seasonId: '11',
              status: 'planned',
            },
            {
              id: 203,
              amount: 10,
              category: 'Divers',
              date: null,
              match: null,
              note: null,
              player: null,
              seasonId: null,
              status: 'open',
            },
          ],
        },
      },
    };

    const { container } = render(
      <FinanceOverviewView result={allSeasonsResult} template={template} />,
    );

    const ledgerRegion = screen.getByRole('region', {
      name: 'Boekingen, scrolbare tabel',
    });
    const ledgerTable = within(ledgerRegion).getByRole('table');
    expect(
      within(ledgerTable)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual([
      'Datum',
      'Categorie',
      'Speler',
      'Wedstrijd',
      'Notitie',
      'Status',
      'Bedrag',
      'Seizoen',
      'Acties',
    ]);
    const ledgerRows = within(ledgerTable).getAllByRole('row');
    expect(normalized(ledgerRows[1]?.textContent)).toContain('2025-2026');
    expect(normalized(ledgerRows[2]?.textContent)).toContain('2026-2027');
    expect(normalized(ledgerRows[3]?.textContent)).toContain('—');

    expect(
      container.querySelector('[data-finance-chart="balance"]'),
    ).toBeTruthy();
  });

  it('renders empty states without a season filter when there are no seasons', () => {
    const { container } = render(
      <FinanceOverviewView result={emptyResult} template={template} />,
    );

    expect(screen.queryByLabelText('Seizoen')).toBeNull();
    expect(screen.queryAllByRole('table')).toHaveLength(0);
    expect(
      screen.getByText(
        'Geen boekingen gevonden voor de geselecteerde periode.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('Er zijn geen openstaande betalingen.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Er zijn geen boekingen voor deze periode.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Geen betaalde inkomsten in deze periode.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Geen betaalde uitgaven in deze periode.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Geen betaalde boekingen met datum in deze periode.'),
    ).toBeTruthy();
    expect(
      container.querySelectorAll('[data-finance-chart] [role="img"]'),
    ).toHaveLength(0);
  });

  it('hides management actions and row edit controls for read-only players', () => {
    const readOnlyResult: FinanceOverviewResult = {
      status: 'ok',
      data: {
        ...okData,
        canManageFinance: false,
      },
    };

    render(
      <FinanceOverviewView
        result={readOnlyResult}
        template={{
          ...template,
          initPageResult: {
            ...template.initPageResult,
            visibleEntities: { collections: [], globals: [] },
          },
        }}
      />,
    );

    expect(screen.queryByRole('link', { name: 'Nieuwe boeking' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Bekijk boekingen' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Acties' })).toBeNull();
    expect(screen.queryByRole('link', { name: /bewerken/i })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Jan Peeters' })).toBeNull();
    expect(screen.getByText('Jan Peeters')).toBeTruthy();
  });

  it('renders a forbidden banner for authenticated users without a finance role', () => {
    const { container } = render(
      <FinanceOverviewView
        result={{ status: 'forbidden', data: null }}
        template={template}
      />,
    );

    const banner = screen.getByRole('alert');
    expect(banner.getAttribute('data-banner-type')).toBe('error');
    expect(banner.textContent).toContain('geen toegang');
    expect(banner.textContent).toContain('actieve gekoppelde spelers');
    expect(screen.queryByRole('link', { name: 'Bekijk boekingen' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Nieuwe boeking' })).toBeNull();
    expect(screen.queryAllByRole('table')).toHaveLength(0);
    expect(container.querySelectorAll('[data-finance-chart]')).toHaveLength(0);
  });

  it('renders a sign-in banner for anonymous visitors', () => {
    render(
      <FinanceOverviewView
        result={{ status: 'unauthenticated', data: null }}
        template={template}
      />,
    );

    const banner = screen.getByRole('alert');
    expect(banner.textContent).toContain('Meld je aan');
    expect(banner.textContent).toContain('actieve gekoppelde speler');
    expect(screen.queryAllByRole('table')).toHaveLength(0);
  });

  it('renders forbidden results returned to the server view wrapper', async () => {
    mockLoadFinanceOverview.mockResolvedValue({
      status: 'forbidden',
      data: null,
    });

    render(await FinanceView(viewProps));

    expect(mockLoadFinanceOverview).toHaveBeenCalledWith({
      payload,
      req,
      seasonParam: '11',
    });
    expect(screen.getByRole('alert').textContent).toContain('geen toegang');
  });

  it('shows a visible notice when single-season balances omit unassigned or unparseable-season bookings', () => {
    const omittedResult: FinanceOverviewResult = {
      status: 'ok',
      data: {
        ...okData,
        overview: {
          ...okData.overview,
          balanceOmissions: {
            unassignedCount: 1,
            unparsedSeasonCount: 2,
          },
        },
      },
    };

    render(<FinanceOverviewView result={omittedResult} template={template} />);

    const notice = screen.getByRole('note');
    expect(notice.textContent).toContain('1 boeking zonder seizoen');
    expect(notice.textContent).toContain(
      '2 boekingen uit een seizoen zonder herkenbaar startjaar',
    );
    expect(notice.textContent).toContain('Alle seizoenen');
  });

  it('renders BalanceTooltip with Europe/Brussels date formatting and euro amount', () => {
    render(
      <BalanceTooltip
        active
        payload={[
          {
            payload: { day: Date.parse('2026-07-01'), balance: 123.45 },
            value: 123.45,
          },
        ]}
      />,
    );

    expect(screen.getByText('1 jul 2026')).toBeTruthy();
    expect(normalized(screen.getByText(/123,45/).textContent)).toBe(
      normalized(formatEuroAmount(123.45)),
    );
  });
});
