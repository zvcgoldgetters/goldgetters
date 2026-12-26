import { describe, expect, it } from 'vitest';
import {
  computeFinanceBalanceHistory,
  computeFinanceOverview,
  computeFinanceTotals,
  filterBookingsBySeason,
  financeStatusLabels,
  formatEuroAmount,
  formatFinanceStatus,
  UNCATEGORIZED_FINANCE_CATEGORY,
  type FinanceBookingInput,
} from './finance';

const booking = (
  overrides: Partial<FinanceBookingInput>,
): FinanceBookingInput => ({
  id: 1,
  amount: 0,
  category: 'Lidgeld',
  date: '2026-01-15',
  status: 'paid',
  ...overrides,
});

const normalizeSpaces = (value: string): string =>
  value.replace(/\u00a0/g, ' ');

describe('computeFinanceTotals', () => {
  it('separates paid income and expenses from open receivables and payables', () => {
    const totals = computeFinanceTotals([
      booking({ id: 1, amount: 100.1, status: 'paid' }),
      booking({ id: 2, amount: 50.2, status: 'paid' }),
      booking({ id: 3, amount: -40.1, status: 'paid' }),
      booking({ id: 4, amount: 30, status: 'planned' }),
      booking({ id: 5, amount: 20.5, status: 'confirmed' }),
      booking({ id: 6, amount: -10, status: 'planned' }),
      booking({
        id: 7,
        amount: -12.25,
        date: null,
        status: 'confirmed',
      }),
    ]);

    expect(totals).toEqual({
      bookingCount: 7,
      cancelledCount: 0,
      expensesPaid: 40.1,
      incomeReceived: 150.3,
      openCount: 4,
      openPayable: 22.25,
      openReceivable: 50.5,
      paidCount: 3,
      undatedCount: 1,
    });
  });

  it('excludes cancelled bookings from totals and counts them separately', () => {
    const totals = computeFinanceTotals([
      booking({ id: 1, amount: 500, status: 'paid' }),
      booking({ id: 2, amount: -100, status: 'paid' }),
      booking({ id: 3, amount: 999, status: 'cancelled' }),
      booking({ id: 4, amount: -999, status: 'cancelled' }),
    ]);

    expect(totals).toMatchObject({
      bookingCount: 2,
      cancelledCount: 2,
      expensesPaid: 100,
      incomeReceived: 500,
      openCount: 0,
      openPayable: 0,
      openReceivable: 0,
      paidCount: 2,
      undatedCount: 0,
    });
  });

  it('rounds each booking to cents and ignores non-finite amounts', () => {
    const totals = computeFinanceTotals([
      booking({ id: 1, amount: 0.1, status: 'paid' }),
      booking({ id: 2, amount: 0.2, status: 'paid' }),
      booking({ id: 3, amount: -0.1, status: 'paid' }),
      booking({ id: 4, amount: -0.2, status: 'paid' }),
      booking({ id: 5, amount: Number.NaN, status: 'paid' }),
      booking({ id: 6, amount: Number.POSITIVE_INFINITY, status: 'paid' }),
      booking({ id: 7, amount: null, status: 'planned' }),
      booking({ id: 8, amount: undefined, status: 'confirmed' }),
      booking({ id: 9, amount: -0.001, status: 'planned' }),
      booking({ id: 10, amount: -0.001, status: 'paid' }),
    ]);

    expect(totals).toMatchObject({
      expensesPaid: 0.3,
      incomeReceived: 0.3,
      openCount: 3,
      openPayable: 0,
      openReceivable: 0,
      paidCount: 7,
    });
    expect(Object.is(totals.openPayable, -0)).toBe(false);
    expect(Object.is(totals.expensesPaid, -0)).toBe(false);

    const overview = computeFinanceOverview([
      booking({ id: 11, amount: -0.001, status: 'planned', date: null }),
    ]);
    expect(overview.openPayments).toHaveLength(1);
    expect(Object.is(overview.openPayments[0]?.amount, -0)).toBe(false);
  });

  it('keeps totals and displayed payments reconciled at cent precision', () => {
    const overview = computeFinanceOverview([
      booking({ id: 1, amount: 1.005, category: 'Lidgeld', status: 'planned' }),
      booking({ id: 2, amount: 1.005, category: 'Lidgeld', status: 'planned' }),
      booking({
        id: 3,
        amount: -1.005,
        category: 'Lidgeld',
        status: 'planned',
      }),
      booking({
        id: 4,
        amount: 99.999,
        category: 'Divers',
        status: 'cancelled',
      }),
    ]);

    expect(overview.totals.openReceivable).toBe(2.02);
    expect(overview.totals.openPayable).toBe(1.01);
    expect(overview.categories[0]?.openReceivable).toBe(2.02);
    expect(overview.categories[0]?.openPayable).toBe(1.01);
    expect(
      overview.openPayments.reduce(
        (total, payment) => total + payment.amount,
        0,
      ),
    ).toBe(1.01);
    expect(overview.totals.cancelledCount).toBe(1);
  });

  it('treats missing statuses as open and counts every open booking without a valid date as undated', () => {
    const totals = computeFinanceTotals([
      booking({ id: 1, amount: 25, status: null }),
      booking({ id: 2, amount: 15, date: null, status: '  ' }),
      booking({ id: 3, amount: -5, status: 'planned', date: null }),
      booking({ id: 4, amount: -5, status: 'confirmed', date: 'invalid' }),
      booking({ id: 5, amount: -5, status: 'confirmed', date: '  ' }),
      booking({ id: 6, amount: 10, status: 'paid', date: null }),
      booking({ id: 7, amount: -4, status: 'paid', date: null }),
    ]);

    expect(totals).toMatchObject({
      bookingCount: 7,
      incomeReceived: 0,
      openCount: 7,
      openPayable: 19,
      openReceivable: 50,
      paidCount: 0,
      undatedCount: 6,
    });
  });

  it('accepts empty input', () => {
    expect(computeFinanceTotals([])).toEqual({
      bookingCount: 0,
      cancelledCount: 0,
      expensesPaid: 0,
      incomeReceived: 0,
      openCount: 0,
      openPayable: 0,
      openReceivable: 0,
      paidCount: 0,
      undatedCount: 0,
    });
  });
});

describe('computeFinanceOverview', () => {
  it('groups non-cancelled bookings by category in canonical then alphabetical order', () => {
    const overview = computeFinanceOverview([
      booking({ id: 1, category: 'Zaalhuur', amount: -30, status: 'planned' }),
      booking({ id: 2, category: 'Lidgeld', amount: 100, status: 'paid' }),
      booking({ id: 3, category: 'Lidgeld', amount: -25, status: 'paid' }),
      booking({ id: 4, category: 'Lidgeld', amount: 50, status: 'confirmed' }),
      booking({ id: 5, category: 'Onbekend B', amount: 10, status: 'paid' }),
      booking({ id: 6, category: 'Onbekend A', amount: 5, status: 'paid' }),
      booking({ id: 7, category: null, amount: 20, status: 'paid' }),
      booking({ id: 8, category: '', amount: 15, status: 'paid' }),
      booking({ id: 9, category: 'Divers', amount: 999, status: 'cancelled' }),
      booking({ id: 10, category: 'Boete', amount: 4, status: 'paid' }),
    ]);

    expect(overview.categories.map((category) => category.category)).toEqual([
      'Lidgeld',
      'Zaalhuur',
      'Boete',
      'Onbekend A',
      'Onbekend B',
      UNCATEGORIZED_FINANCE_CATEGORY,
    ]);

    expect(overview.categories[0]).toEqual({
      bookingCount: 3,
      cancelledCount: 0,
      category: 'Lidgeld',
      expensesPaid: 25,
      incomeReceived: 100,
      openCount: 1,
      openPayable: 0,
      openReceivable: 50,
      paidCount: 2,
      undatedCount: 0,
    });
    expect(overview.categories[1]).toMatchObject({
      category: 'Zaalhuur',
      expensesPaid: 0,
      openPayable: 30,
      openReceivable: 0,
    });
    expect(overview.categories.at(-1)).toMatchObject({
      category: UNCATEGORIZED_FINANCE_CATEGORY,
      incomeReceived: 35,
      paidCount: 2,
    });
    expect(
      overview.categories.some(({ category }) => category === 'Divers'),
    ).toBe(false);
    expect(overview.totals.cancelledCount).toBe(1);
    expect(overview.totals.paidCount).toBe(7);
  });

  it('builds open payments without cancelled or dated paid bookings and sorts dated ones first', () => {
    const overview = computeFinanceOverview([
      booking({
        id: 5,
        amount: 50,
        category: ' sponsoring ',
        date: '2026-02-01',
        note: '  Factuur 2  ',
        status: ' planned ',
      }),
      booking({
        id: 7,
        amount: -12.345,
        category: null,
        date: '2026-01-15',
        note: '   ',
        status: 'confirmed',
      }),
      booking({
        id: 2,
        amount: 20,
        date: '2026-01-15',
        note: null,
        status: 'planned',
      }),
      booking({
        id: 10,
        amount: 10,
        date: '2026-01-15',
        note: undefined,
        status: 'confirmed',
      }),
      booking({
        id: 3,
        amount: -15,
        category: '',
        date: 'not-a-date',
        note: '',
        status: null,
      }),
      booking({
        id: null,
        amount: 1,
        date: null,
        status: 'planned',
      }),
      booking({ id: 8, amount: 100, status: 'paid' }),
      booking({ id: 11, amount: 10, status: 'paid', date: null }),
      booking({ id: 9, amount: 100, status: 'cancelled' }),
    ]);

    expect(overview.openPayments).toEqual([
      {
        id: 2,
        amount: 20,
        category: 'Lidgeld',
        date: '2026-01-15',
        note: null,
        status: 'planned',
      },
      {
        id: 7,
        amount: -12.35,
        category: UNCATEGORIZED_FINANCE_CATEGORY,
        date: '2026-01-15',
        note: null,
        status: 'confirmed',
      },
      {
        id: 10,
        amount: 10,
        category: 'Lidgeld',
        date: '2026-01-15',
        note: null,
        status: 'confirmed',
      },
      {
        id: 5,
        amount: 50,
        category: 'sponsoring',
        date: '2026-02-01',
        note: 'Factuur 2',
        status: 'planned',
      },
      {
        id: 3,
        amount: -15,
        category: UNCATEGORIZED_FINANCE_CATEGORY,
        date: null,
        note: null,
        status: 'open',
      },
      {
        id: 11,
        amount: 10,
        category: 'Lidgeld',
        date: null,
        note: null,
        status: 'open',
      },
      {
        id: null,
        amount: 1,
        category: 'Lidgeld',
        date: null,
        note: null,
        status: 'planned',
      },
    ]);
  });

  it('filters bookings, categories, and open payments by season', () => {
    const bookings = [
      booking({
        id: 1,
        amount: 100,
        status: 'paid',
        season: { id: 2 },
      }),
      booking({ id: 2, amount: 50, status: 'planned', season: '2' }),
      booking({ id: 3, amount: 30, status: 'paid', season: 3 }),
      booking({ id: 4, amount: 20, status: 'planned', season: null }),
    ];

    const selected = computeFinanceOverview(bookings, { seasonId: '2' });
    expect(selected.totals).toMatchObject({
      bookingCount: 2,
      incomeReceived: 100,
      openReceivable: 50,
    });
    expect(selected.categories).toHaveLength(1);
    expect(selected.openPayments.map(({ id }) => id)).toEqual([2]);

    const allSeasons = computeFinanceOverview(bookings);
    expect(allSeasons.totals.bookingCount).toBe(4);

    const unknownSeason = computeFinanceOverview(bookings, { seasonId: 99 });
    expect(unknownSeason).toEqual({
      balance: null,
      balanceOmissions: { unassignedCount: 0, unparsedSeasonCount: 0 },
      categories: [],
      charts: {
        expenses: { items: [], total: 0 },
        income: { items: [], total: 0 },
      },
      ledger: [],
      openPayments: [],
      totals: computeFinanceTotals([]),
    });
  });

  it('carries paid and open bookings from earlier seasons into the respective balances', () => {
    const bookings = [
      booking({ season: 20, amount: 231.74 }),
      booking({ season: 20, amount: 5, status: 'open' }),
      booking({ season: 10, amount: 1143.5 }),
      booking({ season: 10, amount: -1150.65 }),
      booking({ season: 10, amount: -2, status: 'open' }),
      booking({ season: 10, amount: 100, status: 'cancelled' }),
      booking({ season: 30, amount: 500 }),
    ];
    const { balance } = computeFinanceOverview(bookings, {
      seasonId: 10,
      seasons: [
        { id: '10', label: 'Kern 2025', period: '2025-2026' },
        { id: '30', label: '2026-2027', period: null },
        { id: '20', label: '2024-2025', period: null },
      ],
    });
    expect(balance).toEqual({
      opening: 231.74,
      paid: 224.59,
      projected: 227.59,
    });
    expect(computeFinanceOverview(bookings).balance).toEqual({
      opening: 0,
      paid: 724.59,
      projected: 727.59,
    });
  });

  it('plots one closing balance per day and reconciles with the paid balance', () => {
    const { balance, ledger } = computeFinanceOverview([
      booking({ amount: -20, date: '2026-03-16', status: 'paid' }),
      booking({ amount: 10, date: '2026-03-01T22:00:00Z' }),
      booking({ amount: 100, date: '2026-03-01' }),
      booking({ amount: 25, date: '2026-03-12', status: 'open' }),
      booking({ amount: 40, date: null }),
      booking({ amount: 50, status: 'cancelled' }),
    ]);
    const history = computeFinanceBalanceHistory(ledger, balance?.opening ?? 0);
    expect(history).toEqual([
      { day: Date.parse('2026-02-28'), balance: 0 },
      { day: Date.parse('2026-03-01'), balance: 110 },
      { day: Date.parse('2026-03-16'), balance: 90 },
    ]);
    expect(history.at(-1)?.balance).toBe(balance?.paid);
    expect(computeFinanceBalanceHistory([], 20)).toEqual([]);
  });

  it('buckets DST-midnight timestamps by Europe/Brussels calendar day', () => {
    const { ledger } = computeFinanceOverview([
      booking({ id: 1, amount: 10, date: '2026-06-30T21:59:59Z' }),
      booking({ id: 2, amount: 25, date: '2026-06-30T22:00:00Z' }),
      booking({ id: 3, amount: 5, date: '2026-03-01T23:00:00Z' }),
      booking({ id: 4, amount: 100, date: '2026-07-01T00:00:00+02:00' }),
    ]);

    expect(computeFinanceBalanceHistory(ledger, 0)).toEqual([
      { day: Date.parse('2026-03-01'), balance: 0 },
      { day: Date.parse('2026-03-02'), balance: 5 },
      { day: Date.parse('2026-06-30'), balance: 15 },
      { day: Date.parse('2026-07-01'), balance: 140 },
    ]);
  });

  it('reports omitted unassigned and unparseable-season bookings for single-season balances', () => {
    const seasons = [
      { id: '10', label: '2025-2026', period: '2025-2026' },
      { id: '11', label: '2026-2027', period: '2026-2027' },
      { id: '12', label: '2027-2028', period: '2027-2028' },
      { id: '99', label: 'Oud archief', period: null },
    ];
    const bookings = [
      booking({ id: 1, season: 10, amount: 50 }),
      booking({ id: 2, season: 11, amount: 100 }),
      booking({ id: 3, season: 12, amount: 200 }),
      booking({ id: 4, season: null, amount: -20, status: 'confirmed' }),
      booking({ id: 5, season: null, amount: -10, status: 'cancelled' }),
      booking({ id: 6, season: 99, amount: 30, status: 'paid' }),
      booking({ id: 7, season: 888, amount: 15, status: 'planned' }),
    ];

    const singleSeason = computeFinanceOverview(bookings, {
      seasonId: '11',
      seasons,
    });
    expect(singleSeason.balance).toEqual({
      opening: 50,
      paid: 150,
      projected: 150,
    });
    expect(singleSeason.balanceOmissions).toEqual({
      unassignedCount: 1,
      unparsedSeasonCount: 2,
    });

    const allSeasons = computeFinanceOverview(bookings, { seasons });
    expect(allSeasons.balanceOmissions).toEqual({
      unassignedCount: 0,
      unparsedSeasonCount: 0,
    });

    const unparsedSelected = computeFinanceOverview(bookings, {
      seasonId: '99',
      seasons,
    });
    expect(unparsedSelected.balance).toBeNull();
    expect(unparsedSelected.balanceOmissions).toEqual({
      unassignedCount: 0,
      unparsedSeasonCount: 0,
    });
  });

  it('includes every booking status in the ledger and sorts dated entries newest first', () => {
    const overview = computeFinanceOverview([
      booking({
        id: 1,
        amount: 100.004,
        category: ' Lidgeld ',
        date: '2026-01-15',
        note: '  Contributie  ',
        season: { id: 11 },
        status: 'paid',
      }),
      booking({
        id: 2,
        amount: 50,
        category: null,
        date: '2026-01-15',
        note: '   ',
        season: '11',
        status: ' planned ',
      }),
      booking({
        id: 3,
        amount: -30,
        category: 'Zaalhuur',
        date: '2026-02-01',
        note: 'Annulatie',
        season: 11,
        status: 'cancelled',
      }),
      booking({
        id: 4,
        amount: 10,
        category: 'Divers',
        date: null,
        note: null,
        season: null,
        status: 'paid',
      }),
      booking({
        id: 5,
        amount: 15,
        category: 'Boete',
        date: '2025-12-01',
        note: null,
        season: 10,
        status: 'paid',
      }),
    ]);

    expect(overview.ledger).toEqual([
      {
        id: 3,
        amount: -30,
        category: 'Zaalhuur',
        date: '2026-02-01',
        match: null,
        note: 'Annulatie',
        player: null,
        seasonId: 11,
        status: 'cancelled',
      },
      {
        id: 1,
        amount: 100,
        category: 'Lidgeld',
        date: '2026-01-15',
        match: null,
        note: 'Contributie',
        player: null,
        seasonId: 11,
        status: 'paid',
      },
      {
        id: 2,
        amount: 50,
        category: UNCATEGORIZED_FINANCE_CATEGORY,
        date: '2026-01-15',
        match: null,
        note: null,
        player: null,
        seasonId: '11',
        status: 'planned',
      },
      {
        id: 5,
        amount: 15,
        category: 'Boete',
        date: '2025-12-01',
        match: null,
        note: null,
        player: null,
        seasonId: 10,
        status: 'paid',
      },
      {
        id: 4,
        amount: 10,
        category: 'Divers',
        date: null,
        match: null,
        note: null,
        player: null,
        seasonId: null,
        status: 'open',
      },
    ]);
  });

  it('builds income and expense category charts from paid dated bookings', () => {
    const overview = computeFinanceOverview([
      booking({
        id: 1,
        amount: 100,
        category: 'Lidgeld',
        date: '2026-01-15',
        status: 'paid',
      }),
      booking({
        id: 2,
        amount: 50,
        category: 'Sponsoring',
        date: '2026-02-01',
        status: 'paid',
      }),
      booking({
        id: 3,
        amount: -20,
        category: 'Zaalhuur',
        date: '2026-02-15',
        status: 'paid',
      }),
      booking({
        id: 4,
        amount: -30,
        category: 'Kledij',
        date: '2026-03-01',
        status: 'paid',
      }),
      booking({
        id: 5,
        amount: 500,
        category: 'Lidgeld',
        date: '2026-03-02',
        status: 'planned',
      }),
      booking({
        id: 6,
        amount: 999,
        category: 'Lidgeld',
        date: '2026-03-03',
        status: 'cancelled',
      }),
      booking({
        id: 7,
        amount: 40,
        category: 'Sponsoring',
        date: null,
        status: 'paid',
      }),
    ]);

    expect(overview.charts.income).toEqual({
      items: [
        { amount: 100, category: 'Lidgeld', percentage: 66.7 },
        { amount: 50, category: 'Sponsoring', percentage: 33.3 },
      ],
      total: 150,
    });
    expect(overview.charts.expenses).toEqual({
      items: [
        { amount: 20, category: 'Zaalhuur', percentage: 40 },
        { amount: 30, category: 'Kledij', percentage: 60 },
      ],
      total: 50,
    });
  });
});

describe('filterBookingsBySeason', () => {
  const bookings = [
    booking({ id: 1, season: 2 }),
    booking({ id: 2, season: '2' }),
    booking({ id: 3, season: { id: 2 } }),
    booking({ id: 4, season: 3 }),
    booking({ id: 5, season: null }),
    booking({ id: 6 }),
  ];

  it('matches populated, numeric, and string relation ids', () => {
    expect(filterBookingsBySeason(bookings, 2).map(({ id }) => id)).toEqual([
      1, 2, 3,
    ]);
    expect(filterBookingsBySeason(bookings, ' 2 ').map(({ id }) => id)).toEqual(
      [1, 2, 3],
    );
  });

  it('returns every booking as a new array when no season is selected', () => {
    const result = filterBookingsBySeason(bookings, '');
    expect(result).toEqual(bookings);
    expect(result).not.toBe(bookings);
    expect(filterBookingsBySeason(bookings, null)).toEqual(bookings);
    expect(filterBookingsBySeason(bookings, undefined)).toEqual(bookings);
  });
});

describe('finance presentation helpers', () => {
  it('formats euro amounts in nl-BE and falls back to zero for invalid numbers', () => {
    expect(normalizeSpaces(formatEuroAmount(1234.5))).toBe('€ 1.234,50');
    expect(normalizeSpaces(formatEuroAmount(-1234.5))).toBe('€ -1.234,50');
    expect(normalizeSpaces(formatEuroAmount(0))).toBe('€ 0,00');
    expect(normalizeSpaces(formatEuroAmount(-0))).toBe('€ 0,00');
    expect(normalizeSpaces(formatEuroAmount(Number.NaN))).toBe('€ 0,00');
    expect(normalizeSpaces(formatEuroAmount(Number.POSITIVE_INFINITY))).toBe(
      '€ 0,00',
    );
  });

  it('maps known booking statuses to Dutch labels and preserves unknown values', () => {
    expect(financeStatusLabels).toMatchObject({
      planned: 'Gepland',
      confirmed: 'Bevestigd',
      paid: 'Betaald',
      cancelled: 'Geannuleerd',
    });
    expect(formatFinanceStatus('planned')).toBe('Gepland');
    expect(formatFinanceStatus('confirmed')).toBe('Bevestigd');
    expect(formatFinanceStatus('open')).toBe('Open');
    expect(formatFinanceStatus('custom')).toBe('custom');
  });
});
