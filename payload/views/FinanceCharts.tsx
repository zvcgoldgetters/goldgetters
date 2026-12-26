'use client';

import {
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatEuroAmount,
  type FinanceBalancePoint,
  type FinanceCategoryChart,
  type FinanceCategoryChartItem,
} from '../../lib/finance';
import styles from './FinanceCharts.module.scss';
import viewStyles from './FinanceView.module.scss';

const CHART_COLOR_VARIABLES = [
  'var(--finance-chart-1)',
  'var(--finance-chart-2)',
  'var(--finance-chart-3)',
  'var(--finance-chart-4)',
  'var(--finance-chart-5)',
] as const;

const formatPercentage = (percentage: number): string =>
  `${percentage.toLocaleString('nl-BE', { maximumFractionDigits: 1 })}%`;

const buildCategoryAriaLabel = (
  title: string,
  chart: FinanceCategoryChart,
): string =>
  `${title}: ${chart.items
    .map((item) => `${item.category} ${formatEuroAmount(item.amount)}`)
    .join(', ')}. Totaal ${formatEuroAmount(chart.total)}.`;

type CategoryTooltipProps = {
  active?: boolean;
  payload?: readonly {
    payload?: FinanceCategoryChartItem;
  }[];
};

export function CategoryTooltip({ active, payload }: CategoryTooltipProps) {
  const item = payload?.[0]?.payload;
  if (!active || item === undefined) {
    return null;
  }

  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{item.category}</p>
      <p className={styles.tooltipValue}>{formatEuroAmount(item.amount)}</p>
      <p className={styles.tooltipMeta}>{formatPercentage(item.percentage)}</p>
    </div>
  );
}

type BalanceTooltipProps = {
  active?: boolean;
  label?: number | string;
  payload?: readonly {
    payload?: FinanceBalancePoint;
    value?: number;
  }[];
};

export function BalanceTooltip({
  active,
  label,
  payload,
}: BalanceTooltipProps) {
  const point = payload?.[0]?.payload;
  const rawDay =
    point?.day ?? (label === undefined ? undefined : Number(label));
  const value = payload?.[0]?.value ?? point?.balance;
  if (
    !active ||
    rawDay === undefined ||
    !Number.isFinite(rawDay) ||
    typeof value !== 'number'
  ) {
    return null;
  }

  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{fullDate.format(rawDay)}</p>
      <p className={styles.tooltipValue}>{formatEuroAmount(value)}</p>
    </div>
  );
}

function CategoryChartCard({
  chart,
  emptyText,
  kind,
  subtitle,
  title,
}: {
  chart: FinanceCategoryChart;
  emptyText: string;
  kind: 'income' | 'expenses';
  subtitle: string;
  title: string;
}) {
  const hasItems = chart.items.length > 0;

  return (
    <figure className={styles.chartCard} data-finance-chart={kind}>
      <figcaption className={styles.chartHeader}>
        <h3>{title}</h3>
        <p>{subtitle}</p>
      </figcaption>
      {hasItems ? (
        <div className={styles.categoryBody}>
          <div
            aria-label={buildCategoryAriaLabel(title, chart)}
            className={styles.donutCanvas}
            role="img"
          >
            <ResponsiveContainer height={200} width="100%">
              <PieChart accessibilityLayer={false}>
                <Pie
                  data={chart.items.map((item, index) => ({
                    ...item,
                    fill: CHART_COLOR_VARIABLES[
                      index % CHART_COLOR_VARIABLES.length
                    ],
                  }))}
                  dataKey="amount"
                  innerRadius="62%"
                  isAnimationActive={false}
                  nameKey="category"
                  outerRadius="88%"
                  paddingAngle={2}
                  stroke="var(--theme-elevation-50)"
                  strokeWidth={2}
                />
                <Tooltip content={<CategoryTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div aria-hidden="true" className={styles.donutCenter}>
              <span className={styles.donutTotal}>
                {formatEuroAmount(chart.total)}
              </span>
              <span className={styles.donutCaption}>Totaal</span>
            </div>
          </div>
          <ul aria-label={`${title} per categorie`} className={styles.legend}>
            {chart.items.map((item, index) => (
              <li className={styles.legendRow} key={item.category}>
                <span className={styles.legendLabel}>
                  <span
                    aria-hidden="true"
                    className={styles.swatch}
                    data-chart-swatch={index % CHART_COLOR_VARIABLES.length}
                  />
                  {item.category}
                </span>
                <span className={styles.legendValue}>
                  {formatEuroAmount(item.amount)}{' '}
                  <span className={styles.legendPercentage}>
                    ({formatPercentage(item.percentage)})
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={viewStyles.empty} data-finance-empty>
          {emptyText}
        </p>
      )}
    </figure>
  );
}

export function FinanceCategoryCharts({
  expenses,
  income,
}: {
  expenses: FinanceCategoryChart;
  income: FinanceCategoryChart;
}) {
  return (
    <div className={styles.categoryGrid}>
      <CategoryChartCard
        chart={income}
        emptyText="Geen betaalde inkomsten in deze periode."
        kind="income"
        subtitle="Betaalde ontvangsten per categorie"
        title="Inkomsten"
      />
      <CategoryChartCard
        chart={expenses}
        emptyText="Geen betaalde uitgaven in deze periode."
        kind="expenses"
        subtitle="Betaalde uitgaven per categorie"
        title="Uitgaven"
      />
    </div>
  );
}

const shortDate = new Intl.DateTimeFormat('nl-BE', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
  timeZone: 'Europe/Brussels',
});
const fullDate = new Intl.DateTimeFormat('nl-BE', {
  dateStyle: 'medium',
  timeZone: 'Europe/Brussels',
});
const euroTick = new Intl.NumberFormat('nl-BE', { maximumFractionDigits: 2 });

export function FinanceBalanceChart({
  points,
}: {
  points: FinanceBalancePoint[] | null;
}) {
  const first = points?.[0];
  const last = points?.at(-1);

  return (
    <figure className={styles.chartCard} data-finance-chart="balance">
      <figcaption className={styles.chartHeader}>
        <h2>Stand van de rekening</h2>
        <p>Saldo op basis van betaalde boekingen per dag.</p>
      </figcaption>
      {points && first && last ? (
        <>
          <p>
            Beginsaldo {formatEuroAmount(first.balance)} · Eindsaldo{' '}
            {formatEuroAmount(last.balance)}
          </p>
          <div
            aria-label={`Stand van de rekening: beginsaldo ${formatEuroAmount(first.balance)}, eindsaldo ${formatEuroAmount(last.balance)}.`}
            role="img"
          >
            <ResponsiveContainer width="100%" height={280} minWidth={0}>
              <LineChart data={points} title="Stand van de rekening">
                <CartesianGrid
                  vertical={false}
                  stroke="var(--theme-border-color)"
                />
                <XAxis
                  dataKey="day"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  ticks={
                    points.length <= 5
                      ? points.map(({ day }) => day)
                      : undefined
                  }
                  tickFormatter={(value: number) => shortDate.format(value)}
                  tick={{ fill: 'var(--theme-text)', fontSize: 12 }}
                  minTickGap={20}
                />
                <YAxis
                  unit=" €"
                  width={88}
                  domain={['auto', 'auto']}
                  tickFormatter={(value: number) => euroTick.format(value)}
                  tick={{ fill: 'var(--theme-text)', fontSize: 12 }}
                />
                <ReferenceLine y={0} stroke="var(--theme-elevation-500)" />
                <Tooltip content={<BalanceTooltip />} />
                <Line
                  name="Saldo"
                  type="stepAfter"
                  dataKey="balance"
                  stroke="var(--theme-text)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <details className={styles.balanceDetails}>
            <summary>Dagsaldi als tabel</summary>
            <div
              aria-label="Dagsaldi, scrolbare tabel"
              className={viewStyles.tableScroll}
              data-finance-table-scroll
              role="region"
              tabIndex={0}
            >
              <div className="table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Datum</th>
                      <th className={styles.balanceAmount} scope="col">
                        Saldo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {points.map(({ day, balance }) => (
                      <tr key={day}>
                        <th className={styles.balanceDate} scope="row">
                          {day === first.day
                            ? 'Beginsaldo'
                            : fullDate.format(day)}
                        </th>
                        <td className={styles.balanceAmount}>
                          {formatEuroAmount(balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </>
      ) : (
        <p className={viewStyles.empty}>
          {points === null
            ? 'Saldo niet beschikbaar voor dit seizoen.'
            : 'Geen betaalde boekingen met datum in deze periode.'}
        </p>
      )}
    </figure>
  );
}
