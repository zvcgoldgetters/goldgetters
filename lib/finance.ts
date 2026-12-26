import type { PayloadRelationId } from './payload-relations';

export const financeCategories = [
  'Lidgeld',
  'Inschrijving',
  'Licentie',
  'Website',
  'Zaalhuur',
  'Sponsoring',
  'Scheidsrechter',
  'Kledij',
  'Divers',
  'Boete',
  'Cadeau',
] as const;

export type FinanceCategory = (typeof financeCategories)[number];

export const UNCATEGORIZED_FINANCE_CATEGORY = 'Zonder categorie';

export const financeStatusLabels: Readonly<Record<string, string>> = {
  planned: 'Gepland',
  confirmed: 'Bevestigd',
  paid: 'Betaald',
  cancelled: 'Geannuleerd',
  open: 'Open',
};

export type FinanceRelationInput =
  PayloadRelationId | { id?: PayloadRelationId | null } | null | undefined;

export type FinanceBookingInput = {
  id?: PayloadRelationId | null;
  amount?: number | null;
  category?: string | null;
  date?: string | null;
  matchId?: PayloadRelationId;
  match?: string | null;
  note?: string | null;
  playerId?: PayloadRelationId;
  player?: string | null;
  season?: FinanceRelationInput;
  status?: string | null;
};

export type FinanceTotals = {
  /** Number of paid and open bookings; cancelled bookings are excluded. */
  bookingCount: number;
  cancelledCount: number;
  expensesPaid: number;
  incomeReceived: number;
  openCount: number;
  openPayable: number;
  openReceivable: number;
  paidCount: number;
  undatedCount: number;
};

export type FinanceCategoryTotal = FinanceTotals & {
  category: string;
};

export type FinanceOpenPayment = {
  amount: number;
  category: string;
  date: string | null;
  id: PayloadRelationId | null;
  note: string | null;
  status: string;
};

export type FinanceSeasonInput = {
  id: PayloadRelationId;
  label: string;
  period?: string | null;
};

export type FinanceLedgerEntry = {
  amount: number;
  category: string;
  date: string | null;
  id: PayloadRelationId | null;
  matchId?: PayloadRelationId;
  match: string | null;
  note: string | null;
  playerId?: PayloadRelationId;
  player: string | null;
  seasonId: PayloadRelationId | null;
  status: string;
};

export type FinanceCategoryChartItem = {
  amount: number;
  category: string;
  percentage: number;
};

export type FinanceCategoryChart = {
  items: FinanceCategoryChartItem[];
  total: number;
};

export type FinanceCharts = {
  expenses: FinanceCategoryChart;
  income: FinanceCategoryChart;
};

type FinanceSeason = {
  id: string;
  label: string;
  period: string | null;
};

export type FinanceBalance = {
  opening: number;
  paid: number;
  projected: number;
};

export type FinanceBalanceOmissions = {
  /** Non-cancelled bookings without a season, excluded from single-season balances. */
  unassignedCount: number;
  /** Non-cancelled bookings linked to a season without a recognizable start year. */
  unparsedSeasonCount: number;
};

export type FinanceOverview = {
  balance: FinanceBalance | null;
  balanceOmissions: FinanceBalanceOmissions;
  categories: FinanceCategoryTotal[];
  charts: FinanceCharts;
  ledger: FinanceLedgerEntry[];
  openPayments: FinanceOpenPayment[];
  totals: FinanceTotals;
};

type TotalsAccumulator = {
  cancelledCount: number;
  expensesPaidCents: number;
  incomeReceivedCents: number;
  openCount: number;
  openPayableCents: number;
  openReceivableCents: number;
  paidCount: number;
  undatedCount: number;
};

const emptyAccumulator: TotalsAccumulator = {
  cancelledCount: 0,
  expensesPaidCents: 0,
  incomeReceivedCents: 0,
  openCount: 0,
  openPayableCents: 0,
  openReceivableCents: 0,
  paidCount: 0,
  undatedCount: 0,
};

const categoryOrder = new Map<string, number>(
  financeCategories.map((category, index) => [category, index]),
);

const normalizeStatus = (status: string | null | undefined): string => {
  const normalized = status?.trim().toLowerCase() ?? '';
  return normalized === '' ? 'open' : normalized;
};

const normalizeCategory = (category: string | null | undefined): string => {
  const trimmed = category?.trim() ?? '';
  return trimmed === '' ? UNCATEGORIZED_FINANCE_CATEGORY : trimmed;
};

const normalizeAmount = (amount: number | null | undefined): number =>
  typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;

const normalizeNote = (note: string | null | undefined): string | null => {
  const trimmed = note?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
};

const normalizeDate = (date: string | null | undefined): string | null => {
  if (typeof date !== 'string') {
    return null;
  }
  const trimmed = date.trim();
  return trimmed !== '' && Number.isFinite(Date.parse(trimmed))
    ? trimmed
    : null;
};

const CENTS_PER_EURO = 100;

const toCents = (value: number): number => {
  const cents =
    Math.sign(value) *
    Math.round((Math.abs(value) + Number.EPSILON) * CENTS_PER_EURO);
  return cents === 0 ? 0 : cents;
};

const fromCents = (value: number): number => value / CENTS_PER_EURO;

const accumulate = (
  accumulator: TotalsAccumulator,
  booking: FinanceBookingInput,
): TotalsAccumulator => {
  const status = normalizeStatus(booking.status);
  if (status === 'cancelled') {
    return {
      ...accumulator,
      cancelledCount: accumulator.cancelledCount + 1,
    };
  }

  const amountCents = toCents(normalizeAmount(booking.amount));
  const isUndated = normalizeDate(booking.date) === null;
  if (status === 'paid' && !isUndated) {
    return {
      ...accumulator,
      paidCount: accumulator.paidCount + 1,
      incomeReceivedCents:
        accumulator.incomeReceivedCents + (amountCents > 0 ? amountCents : 0),
      expensesPaidCents:
        accumulator.expensesPaidCents + (amountCents < 0 ? -amountCents : 0),
    };
  }

  return {
    ...accumulator,
    openCount: accumulator.openCount + 1,
    undatedCount: accumulator.undatedCount + (isUndated ? 1 : 0),
    openReceivableCents:
      accumulator.openReceivableCents + (amountCents > 0 ? amountCents : 0),
    openPayableCents:
      accumulator.openPayableCents + (amountCents < 0 ? -amountCents : 0),
  };
};

const finalizeTotals = (accumulator: TotalsAccumulator): FinanceTotals => {
  const incomeReceived = fromCents(accumulator.incomeReceivedCents);
  const expensesPaid = fromCents(accumulator.expensesPaidCents);
  const openReceivable = fromCents(accumulator.openReceivableCents);
  const openPayable = fromCents(accumulator.openPayableCents);
  return {
    bookingCount: accumulator.paidCount + accumulator.openCount,
    cancelledCount: accumulator.cancelledCount,
    expensesPaid,
    incomeReceived,
    openCount: accumulator.openCount,
    openPayable,
    openReceivable,
    paidCount: accumulator.paidCount,
    undatedCount: accumulator.undatedCount,
  };
};

export function computeFinanceTotals(
  bookings: readonly FinanceBookingInput[],
): FinanceTotals {
  return finalizeTotals(bookings.reduce(accumulate, emptyAccumulator));
}

const compareCategoryNames = (left: string, right: string): number => {
  const leftOrder = categoryOrder.get(left);
  const rightOrder = categoryOrder.get(right);

  if (leftOrder !== undefined && rightOrder !== undefined) {
    return leftOrder - rightOrder;
  }
  if (leftOrder !== undefined) {
    return -1;
  }
  if (rightOrder !== undefined) {
    return 1;
  }

  return left.localeCompare(right, 'nl');
};

const isOpenBooking = (booking: FinanceBookingInput): boolean => {
  const status = normalizeStatus(booking.status);
  return (
    status !== 'cancelled' &&
    (status !== 'paid' || normalizeDate(booking.date) === null)
  );
};

const toOpenPayment = (booking: FinanceBookingInput): FinanceOpenPayment => {
  const date = normalizeDate(booking.date);
  const status = normalizeStatus(booking.status);
  return {
    id: booking.id ?? null,
    category: normalizeCategory(booking.category),
    date,
    status: status === 'paid' && date === null ? 'open' : status,
    amount: fromCents(toCents(normalizeAmount(booking.amount))),
    note: normalizeNote(booking.note),
  };
};

const compareNullableIds = (
  left: PayloadRelationId | null,
  right: PayloadRelationId | null,
): number => {
  if (left === null && right === null) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }
  return String(left).localeCompare(String(right));
};

const compareOpenPayments = (
  left: FinanceOpenPayment,
  right: FinanceOpenPayment,
): number => {
  if (left.date !== null && right.date !== null) {
    const dateDifference = Date.parse(left.date) - Date.parse(right.date);
    if (dateDifference !== 0) {
      return dateDifference;
    }
  } else if (left.date !== null) {
    return -1;
  } else if (right.date !== null) {
    return 1;
  }

  const idDifference = compareNullableIds(left.id, right.id);
  if (idDifference !== 0) {
    return idDifference;
  }

  return left.category.localeCompare(right.category, 'nl');
};

const resolveRelationId = (
  value: FinanceRelationInput,
): PayloadRelationId | null => {
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  if (typeof value === 'object' && value !== null) {
    return value.id ?? null;
  }
  return null;
};

const toLedgerEntry = (booking: FinanceBookingInput): FinanceLedgerEntry => {
  const date = normalizeDate(booking.date);
  const status = normalizeStatus(booking.status);
  return {
    id: booking.id ?? null,
    amount: fromCents(toCents(normalizeAmount(booking.amount))),
    category: normalizeCategory(booking.category),
    date,
    match: normalizeNote(booking.match),
    ...(booking.matchId === undefined ? {} : { matchId: booking.matchId }),
    note: normalizeNote(booking.note),
    player: normalizeNote(booking.player),
    ...(booking.playerId === undefined ? {} : { playerId: booking.playerId }),
    seasonId: resolveRelationId(booking.season),
    status: status === 'paid' && date === null ? 'open' : status,
  };
};

const compareLedgerEntries = (
  left: FinanceLedgerEntry,
  right: FinanceLedgerEntry,
): number => {
  if (left.date !== null && right.date !== null) {
    const dateDifference = Date.parse(right.date) - Date.parse(left.date);
    if (dateDifference !== 0) {
      return dateDifference;
    }
  } else if (left.date !== null) {
    return -1;
  } else if (right.date !== null) {
    return 1;
  }

  const idDifference = compareNullableIds(left.id, right.id);
  if (idDifference !== 0) {
    return idDifference;
  }

  return left.category.localeCompare(right.category, 'nl');
};

function buildCategoryChart(
  categories: readonly FinanceCategoryTotal[],
  field: 'incomeReceived' | 'expensesPaid',
): FinanceCategoryChart {
  const entries = categories
    .map((category) => ({
      category: category.category,
      cents: toCents(Math.max(category[field], 0)),
    }))
    .filter((entry) => entry.cents > 0);
  const totalCents = entries.reduce((total, entry) => total + entry.cents, 0);
  if (totalCents === 0) {
    return { items: [], total: 0 };
  }

  return {
    items: entries.map((entry) => ({
      amount: fromCents(entry.cents),
      category: entry.category,
      percentage: Math.round((entry.cents / totalCents) * 1000) / 10,
    })),
    total: fromCents(totalCents),
  };
}

export function filterBookingsBySeason<T extends FinanceBookingInput>(
  bookings: readonly T[],
  seasonId: string | number | null | undefined,
): T[] {
  const normalizedSeasonId =
    seasonId === null || seasonId === undefined ? '' : String(seasonId).trim();
  if (normalizedSeasonId === '') {
    return [...bookings];
  }

  return bookings.filter((booking) => {
    const relationId = resolveRelationId(booking.season);
    return relationId !== null && String(relationId) === normalizedSeasonId;
  });
}

const seasonStartYear = ({ period, label }: FinanceSeason): number | null => {
  const year =
    period?.match(/\b(?:19|20)\d{2}\b/)?.[0] ??
    label.match(/\b(?:19|20)\d{2}\b/)?.[0];
  return year === undefined ? null : Number(year);
};

function computeFinanceBalance(
  bookings: readonly FinanceBookingInput[],
  totals: FinanceTotals,
  selectedSeasonId: string,
  seasons: readonly FinanceSeason[],
): FinanceBalance | null {
  const selected = seasons.find(({ id }) => id === selectedSeasonId);
  const selectedYear =
    selected === undefined ? null : seasonStartYear(selected);
  if (selectedSeasonId !== '' && selectedYear === null) {
    return null;
  }

  const earlierIds = new Set(
    seasons
      .filter((season) => {
        const year = seasonStartYear(season);
        return year !== null && selectedYear !== null && year < selectedYear;
      })
      .map(({ id }) => id),
  );
  const previous = computeFinanceTotals(
    bookings.filter(({ season }) => {
      const id = resolveRelationId(season);
      return id !== null && earlierIds.has(String(id));
    }),
  );
  const openingCents =
    toCents(previous.incomeReceived) - toCents(previous.expensesPaid);
  const paidCents =
    openingCents +
    toCents(totals.incomeReceived) -
    toCents(totals.expensesPaid);
  const projectedCents =
    paidCents +
    toCents(previous.openReceivable) -
    toCents(previous.openPayable) +
    toCents(totals.openReceivable) -
    toCents(totals.openPayable);
  return {
    opening: fromCents(openingCents),
    paid: fromCents(paidCents),
    projected: fromCents(projectedCents),
  };
}

function computeFinanceBalanceOmissions(
  bookings: readonly FinanceBookingInput[],
  selectedSeasonId: string,
  seasons: readonly FinanceSeason[],
  balance: FinanceBalance | null,
): FinanceBalanceOmissions {
  if (selectedSeasonId === '' || balance === null) {
    return { unassignedCount: 0, unparsedSeasonCount: 0 };
  }

  const seasonsById = new Map(seasons.map((season) => [season.id, season]));
  return bookings.reduce<FinanceBalanceOmissions>(
    (counts, booking) => {
      if (normalizeStatus(booking.status) === 'cancelled') {
        return counts;
      }
      const relationId = resolveRelationId(booking.season);
      if (relationId === null) {
        return { ...counts, unassignedCount: counts.unassignedCount + 1 };
      }
      const id = String(relationId);
      if (id === selectedSeasonId) {
        return counts;
      }
      const season = seasonsById.get(id);
      if (season === undefined || seasonStartYear(season) === null) {
        return {
          ...counts,
          unparsedSeasonCount: counts.unparsedSeasonCount + 1,
        };
      }
      return counts;
    },
    { unassignedCount: 0, unparsedSeasonCount: 0 },
  );
}

export function computeFinanceOverview(
  bookings: readonly FinanceBookingInput[],
  options: {
    seasonId?: string | number | null;
    seasons?: readonly FinanceSeason[];
  } = {},
): FinanceOverview {
  const normalizedSeasonId =
    options.seasonId === null || options.seasonId === undefined
      ? ''
      : String(options.seasonId).trim();
  const seasons = options.seasons ?? [];
  const filteredBookings = filterBookingsBySeason(bookings, normalizedSeasonId);
  const activeBookings = filteredBookings.filter(
    (booking) => normalizeStatus(booking.status) !== 'cancelled',
  );
  const categoryAccumulators = activeBookings.reduce(
    (accumulators, booking) => {
      const category = normalizeCategory(booking.category);
      const current = accumulators.get(category) ?? emptyAccumulator;
      return new Map([
        ...accumulators,
        [category, accumulate(current, booking)],
      ]);
    },
    new Map<string, TotalsAccumulator>(),
  );

  const categories = [...categoryAccumulators.entries()]
    .sort(([left], [right]) => compareCategoryNames(left, right))
    .map(([category, accumulator]) => ({
      category,
      ...finalizeTotals(accumulator),
    }));

  const openPayments = filteredBookings
    .filter(isOpenBooking)
    .map(toOpenPayment)
    .sort(compareOpenPayments);

  const totals = computeFinanceTotals(filteredBookings);
  const balance = computeFinanceBalance(
    bookings,
    totals,
    normalizedSeasonId,
    seasons,
  );
  return {
    balance,
    balanceOmissions: computeFinanceBalanceOmissions(
      bookings,
      normalizedSeasonId,
      seasons,
      balance,
    ),
    totals,
    categories,
    charts: {
      expenses: buildCategoryChart(categories, 'expensesPaid'),
      income: buildCategoryChart(categories, 'incomeReceived'),
    },
    ledger: filteredBookings.map(toLedgerEntry).sort(compareLedgerEntries),
    openPayments,
  };
}

export type FinanceBalancePoint = {
  day: number;
  balance: number;
};

const MILLISECONDS_PER_DAY = 86_400_000;
const FINANCE_TIME_ZONE = 'Europe/Brussels';

const brusselsDayFormatter = new Intl.DateTimeFormat('en-CA', {
  day: '2-digit',
  month: '2-digit',
  timeZone: FINANCE_TIME_ZONE,
  year: 'numeric',
});

// Bucket paid bookings by Europe/Brussels calendar day so chart and table dates match across DST boundaries.
const getBrusselsDayKey = (timestamp: number): number => {
  const parts = brusselsDayFormatter.formatToParts(timestamp);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  return Math.floor(Date.UTC(year, month - 1, day) / MILLISECONDS_PER_DAY);
};

export function computeFinanceBalanceHistory(
  ledger: readonly FinanceLedgerEntry[],
  openingBalance: number,
): FinanceBalancePoint[] {
  const paidByDay = Object.groupBy(
    ledger.filter(
      ({ status, date }) =>
        status === 'paid' && date !== null && Number.isFinite(Date.parse(date)),
    ),
    ({ date }) => getBrusselsDayKey(Date.parse(date ?? '')),
  );
  const days = Object.keys(paidByDay)
    .map(Number)
    .sort((left, right) => left - right);
  const firstDay = days[0];
  if (firstDay === undefined) {
    return [];
  }
  const openingCents = toCents(openingBalance);
  const balances = days.reduce(
    (points, day) => {
      const previousCents = points.at(-1)?.cents ?? openingCents;
      const cents = (paidByDay[day] ?? []).reduce(
        (total, { amount }) => total + toCents(amount),
        previousCents,
      );
      return [...points, { day: day * MILLISECONDS_PER_DAY, cents }];
    },
    [{ day: (firstDay - 1) * MILLISECONDS_PER_DAY, cents: openingCents }],
  );
  return balances.map(({ day, cents }) => ({ day, balance: fromCents(cents) }));
}

export function formatFinanceStatus(status: string): string {
  return financeStatusLabels[status] ?? status;
}

const euroFormatter = new Intl.NumberFormat('nl-BE', {
  style: 'currency',
  currency: 'EUR',
});

export function formatEuroAmount(amount: number): string {
  const normalized = !Number.isFinite(amount) || amount === 0 ? 0 : amount;
  return euroFormatter.format(normalized);
}
