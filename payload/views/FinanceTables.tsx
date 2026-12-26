import type { Column } from 'payload';
import { formatAdminURL } from 'payload/shared';
import type { ReactNode } from 'react';
import { Button, Pill, Table } from '@payloadcms/ui';
import { formatDate } from '../../lib/date-formatting';
import {
  formatEuroAmount,
  formatFinanceStatus,
  type FinanceCategoryTotal,
  type FinanceLedgerEntry,
  type FinanceOpenPayment,
} from '../../lib/finance';
import type { FinanceSeasonOption } from '../finance/loadFinanceOverview';
import styles from './FinanceView.module.scss';

function makeColumn(
  accessor: string,
  heading: string,
  cells: ReactNode[],
): Column {
  return {
    accessor,
    active: true,
    field: { name: accessor, type: 'text' },
    Heading: heading,
    renderedCells: cells,
  };
}

function formatBookingDate(date: string | null): string {
  return (
    formatDate(date, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }) ?? 'Geen datum'
  );
}

function statusPillStyle(
  status: string,
): 'error' | 'light' | 'success' | 'warning' {
  switch (status) {
    case 'paid':
      return 'success';
    case 'confirmed':
      return 'warning';
    case 'cancelled':
      return 'error';
    default:
      return 'light';
  }
}

export function FinanceCategoryTable({
  categories,
}: {
  categories: FinanceCategoryTotal[];
}) {
  if (categories.length === 0) {
    return (
      <p className={styles.empty} data-finance-empty>
        Geen boekingen gevonden voor de geselecteerde periode.
      </p>
    );
  }

  const rows: Record<string, unknown>[] = categories.map((category) => ({
    id: category.category,
  }));
  const columns: Column[] = [
    makeColumn(
      'category',
      'Categorie',
      categories.map((category) => category.category),
    ),
    makeColumn(
      'income',
      'Inkomsten (boekingen als betaald gemarkeerd)',
      categories.map((category) => formatEuroAmount(category.incomeReceived)),
    ),
    makeColumn(
      'expenses',
      'Uitgaven (boekingen als betaald gemarkeerd)',
      categories.map((category) => formatEuroAmount(category.expensesPaid)),
    ),
    makeColumn(
      'open-receivable',
      'Open te ontvangen (boekingen)',
      categories.map((category) => formatEuroAmount(category.openReceivable)),
    ),
    makeColumn(
      'open-payable',
      'Open te betalen (boekingen)',
      categories.map((category) => formatEuroAmount(category.openPayable)),
    ),
    makeColumn(
      'bookings',
      'Boekingen',
      categories.map((category) => category.bookingCount),
    ),
  ];

  return (
    <div
      aria-label="Per categorie, scrolbare tabel"
      className={styles.tableScroll}
      data-finance-table-scroll
      role="region"
      tabIndex={0}
    >
      <Table columns={columns} data={rows} />
    </div>
  );
}

export function FinanceOpenPaymentsTable({
  payments,
}: {
  payments: FinanceOpenPayment[];
}) {
  if (payments.length === 0) {
    return (
      <p className={styles.empty} data-finance-empty>
        Er zijn geen openstaande betalingen.
      </p>
    );
  }

  const rows: Record<string, unknown>[] = payments.map((payment, index) => ({
    id: payment.id === null ? `open-${index}` : payment.id,
  }));
  const columns: Column[] = [
    makeColumn(
      'category',
      'Categorie',
      payments.map((payment) => payment.category),
    ),
    makeColumn(
      'date',
      'Datum',
      payments.map((payment) => formatBookingDate(payment.date)),
    ),
    makeColumn(
      'status',
      'Status',
      payments.map((payment) => (
        <Pill
          key={`${payment.id ?? 'open'}-status`}
          pillStyle={statusPillStyle(payment.status)}
          size="small"
        >
          {formatFinanceStatus(payment.status)}
        </Pill>
      )),
    ),
    makeColumn(
      'direction',
      'Richting',
      payments.map((payment) =>
        payment.amount < 0 ? 'Te betalen' : 'Te ontvangen',
      ),
    ),
    makeColumn(
      'amount',
      'Bedrag',
      payments.map((payment) => formatEuroAmount(payment.amount)),
    ),
    makeColumn(
      'note',
      'Notitie',
      payments.map((payment) => payment.note ?? '—'),
    ),
  ];

  return (
    <div
      aria-label="Openstaande betalingen, scrolbare tabel"
      className={styles.tableScroll}
      data-finance-table-scroll
      role="region"
      tabIndex={0}
    >
      <Table columns={columns} data={rows} />
    </div>
  );
}

function renderRelatedRecord(
  label: string | null,
  id: string | number | undefined,
  collection: 'players' | 'matches',
  adminRoute: string,
  visibleCollections: readonly string[],
): ReactNode {
  if (
    label === null ||
    id === undefined ||
    !visibleCollections.includes(collection)
  ) {
    return label ?? '—';
  }
  return (
    <a
      className={styles.recordLink}
      href={formatAdminURL({
        adminRoute,
        path: `/collections/${collection}/${encodeURIComponent(String(id))}`,
      })}
    >
      {label}
    </a>
  );
}

export function FinanceLedgerTable({
  adminRoute,
  visibleCollections,
  bookingsUrl,
  canManageFinance,
  entries,
  seasons,
  showSeason,
}: {
  adminRoute: string;
  visibleCollections: readonly string[];
  bookingsUrl: string;
  canManageFinance: boolean;
  entries: FinanceLedgerEntry[];
  seasons: FinanceSeasonOption[];
  showSeason: boolean;
}) {
  if (entries.length === 0) {
    return (
      <p className={styles.empty} data-finance-empty>
        Er zijn geen boekingen voor deze periode.
      </p>
    );
  }

  const seasonLabels = new Map(
    seasons.map((season) => [season.id, season.label]),
  );
  const rows: Record<string, unknown>[] = entries.map((entry, index) => ({
    id: entry.id === null ? `ledger-${index}` : entry.id,
  }));
  const seasonColumns = showSeason
    ? [
        makeColumn(
          'season',
          'Seizoen',
          entries.map((entry) => {
            if (entry.seasonId === null) {
              return '—';
            }
            return seasonLabels.get(String(entry.seasonId)) ?? '—';
          }),
        ),
      ]
    : [];
  const actionColumns: Column[] = canManageFinance
    ? [
        makeColumn(
          'actions',
          'Acties',
          entries.map((entry) => {
            if (entry.id === null) {
              return '—';
            }
            return (
              <Button
                aria-label={`Boeking ${entry.category} van ${formatBookingDate(entry.date)} bewerken`}
                buttonStyle="secondary"
                el="link"
                icon="edit"
                key={`edit-${entry.id}`}
                margin={false}
                size="small"
                to={`${bookingsUrl}/${encodeURIComponent(String(entry.id))}`}
              >
                Bewerken
              </Button>
            );
          }),
        ),
      ]
    : [];
  const columns: Column[] = [
    makeColumn(
      'date',
      'Datum',
      entries.map((entry) => formatBookingDate(entry.date)),
    ),
    makeColumn(
      'category',
      'Categorie',
      entries.map((entry) => entry.category),
    ),
    makeColumn(
      'player',
      'Speler',
      entries.map(({ player, playerId }) =>
        renderRelatedRecord(
          player,
          playerId,
          'players',
          adminRoute,
          visibleCollections,
        ),
      ),
    ),
    makeColumn(
      'match',
      'Wedstrijd',
      entries.map(({ match, matchId }) =>
        renderRelatedRecord(
          match,
          matchId,
          'matches',
          adminRoute,
          visibleCollections,
        ),
      ),
    ),
    makeColumn(
      'note',
      'Notitie',
      entries.map((entry) => entry.note ?? '—'),
    ),
    makeColumn(
      'status',
      'Status',
      entries.map((entry) => (
        <Pill
          key={`${entry.id ?? 'ledger'}-status`}
          pillStyle={statusPillStyle(entry.status)}
          size="small"
        >
          {formatFinanceStatus(entry.status)}
        </Pill>
      )),
    ),
    makeColumn(
      'amount',
      'Bedrag',
      entries.map((entry) => formatEuroAmount(entry.amount)),
    ),
    ...seasonColumns,
    ...actionColumns,
  ];

  return (
    <div
      aria-label="Boekingen, scrolbare tabel"
      className={styles.tableScroll}
      data-finance-table-scroll
      role="region"
      tabIndex={0}
    >
      <Table columns={columns} data={rows} />
    </div>
  );
}
