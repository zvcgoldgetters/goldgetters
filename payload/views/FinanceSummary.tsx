import {
  formatEuroAmount,
  type FinanceBalance,
  type FinanceBalanceOmissions,
  type FinanceTotals,
} from '../../lib/finance';
import styles from './FinanceView.module.scss';

const formatBookingCount = (count: number): string =>
  count === 1 ? '1 boeking' : `${count} boekingen`;

function formatOmissionsNotice({
  unassignedCount,
  unparsedSeasonCount,
}: FinanceBalanceOmissions): string | null {
  const parts = [
    ...(unassignedCount > 0
      ? [`${formatBookingCount(unassignedCount)} zonder seizoen`]
      : []),
    ...(unparsedSeasonCount > 0
      ? [
          `${formatBookingCount(unparsedSeasonCount)} uit een seizoen zonder herkenbaar startjaar`,
        ]
      : []),
  ];
  if (parts.length === 0) {
    return null;
  }
  return `Let op: dit seizoenssaldo bevat geen ${parts.join(' en ')}. Kies "Alle seizoenen" om alle boekingen mee te tellen.`;
}

export function FinanceSummary({
  balance,
  balanceOmissions,
  totals,
}: {
  balance: FinanceBalance | null;
  balanceOmissions: FinanceBalanceOmissions;
  totals: FinanceTotals;
}) {
  const omissionsNotice =
    balance === null ? null : formatOmissionsNotice(balanceOmissions);
  const stats = [
    ...(balance === null
      ? []
      : [
          {
            key: 'opening-balance',
            label: 'Overdracht betaald',
            value: balance.opening,
          },
          {
            key: 'paid-balance',
            label: 'Saldo op basis van betaalde boekingen',
            value: balance.paid,
          },
          {
            key: 'projected-balance',
            label: 'Verwacht saldo incl. openstaande boekingen',
            value: balance.projected,
          },
        ]),
    {
      key: 'income',
      label: 'Inkomsten (boekingen als betaald gemarkeerd)',
      value: totals.incomeReceived,
    },
    {
      key: 'expenses',
      label: 'Uitgaven (boekingen als betaald gemarkeerd)',
      value: totals.expensesPaid,
    },
    {
      key: 'open-receivable',
      label: 'Open te ontvangen (boekingen)',
      value: totals.openReceivable,
    },
    {
      key: 'open-payable',
      label: 'Open te betalen (boekingen)',
      value: totals.openPayable,
    },
  ];

  return (
    <section
      aria-labelledby="finance-summary-heading"
      className={styles.section}
      data-finance-section
    >
      <h2 id="finance-summary-heading">Samenvatting</h2>
      <p className={styles.disclaimer}>
        Bedragen volgen de boekingsstatus en geplande datums, niet bevestigde
        banktransacties.
      </p>
      {balance === null ? (
        <p className={styles.disclaimer}>
          Saldo niet beschikbaar voor een seizoen zonder herkenbaar startjaar.
        </p>
      ) : null}
      {omissionsNotice ? (
        <p className={styles.notice} data-finance-balance-notice role="note">
          {omissionsNotice}
        </p>
      ) : null}
      <dl className={styles.summary} data-finance-summary>
        {stats.map((stat) => (
          <div
            className={styles.stat}
            data-finance-stat={stat.key}
            key={stat.key}
          >
            <dt>{stat.label}</dt>
            <dd>{formatEuroAmount(stat.value)}</dd>
          </div>
        ))}
      </dl>
      <ul
        aria-label="Boekingsaantallen"
        className={styles.counts}
        data-finance-counts
      >
        <li data-finance-count="paid">Betaald: {totals.paidCount}</li>
        <li data-finance-count="open">Open: {totals.openCount}</li>
        <li data-finance-count="undated">
          Zonder datum: {totals.undatedCount}
        </li>
        <li data-finance-count="cancelled">
          Geannuleerd: {totals.cancelledCount}
        </li>
      </ul>
    </section>
  );
}
