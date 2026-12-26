import type { AdminViewServerProps } from 'payload';
import type { ReactNode } from 'react';
import { DefaultTemplate } from '@payloadcms/next/templates';
import { Banner, Button, Gutter } from '@payloadcms/ui';
import { formatAdminURL } from 'payload/shared';
import {
  loadFinanceOverview,
  readSeasonParam,
  type FinanceOverviewData,
  type FinanceOverviewResult,
} from '../finance/loadFinanceOverview';
import { computeFinanceBalanceHistory } from '../../lib/finance';
import { FinanceBalanceChart, FinanceCategoryCharts } from './FinanceCharts';
import { FinanceSeasonFilter } from './FinanceSeasonFilter';
import { FinanceSummary } from './FinanceSummary';
import {
  FinanceCategoryTable,
  FinanceLedgerTable,
  FinanceOpenPaymentsTable,
} from './FinanceTables';
import styles from './FinanceView.module.scss';

type FinanceTemplateProps = Pick<
  AdminViewServerProps,
  | 'i18n'
  | 'initPageResult'
  | 'locale'
  | 'params'
  | 'payload'
  | 'searchParams'
  | 'user'
  | 'viewActions'
>;

function FinanceTemplate({
  children,
  template,
}: {
  children: ReactNode;
  template: FinanceTemplateProps;
}) {
  const {
    initPageResult,
    i18n,
    locale,
    params,
    payload,
    searchParams,
    user,
    viewActions,
  } = template;

  return (
    <DefaultTemplate
      i18n={i18n}
      locale={locale}
      params={params}
      payload={payload}
      permissions={initPageResult.permissions}
      req={initPageResult.req}
      searchParams={searchParams}
      user={user}
      viewActions={viewActions}
      viewType="finance"
      visibleEntities={initPageResult.visibleEntities}
    >
      {children}
    </DefaultTemplate>
  );
}

function FinanceAccessDenied({
  status,
  template,
}: {
  status: 'unauthenticated' | 'forbidden';
  template: FinanceTemplateProps;
}) {
  return (
    <FinanceTemplate template={template}>
      <Gutter>
        <div data-finance-view>
          <header data-finance-header>
            <h1>Financiën</h1>
          </header>
          <Banner type="error">
            {status === 'unauthenticated'
              ? 'Meld je aan als penningmeester, beheerder of actieve gekoppelde speler om de financiën te bekijken.'
              : 'Je hebt geen toegang tot de financiële administratie. Alleen penningmeesters, beheerders en actieve gekoppelde spelers kunnen dit overzicht bekijken.'}
          </Banner>
        </div>
      </Gutter>
    </FinanceTemplate>
  );
}

function FinanceOverviewContent({
  adminRoute,
  visibleCollections,
  bookingsUrl,
  data,
}: {
  adminRoute: string;
  visibleCollections: readonly string[];
  bookingsUrl: string;
  data: FinanceOverviewData;
}) {
  const { overview, seasons, selectedSeasonId } = data;

  return (
    <>
      {seasons.length > 0 ? (
        <FinanceSeasonFilter
          seasons={seasons}
          selectedSeasonId={selectedSeasonId}
        />
      ) : null}
      <FinanceSummary
        balance={overview.balance}
        balanceOmissions={overview.balanceOmissions}
        totals={overview.totals}
      />
      <FinanceBalanceChart
        points={
          overview.balance === null
            ? null
            : computeFinanceBalanceHistory(
                overview.ledger,
                overview.balance.opening,
              )
        }
      />
      <section
        aria-labelledby="finance-charts-heading"
        className={styles.section}
        data-finance-section
      >
        <h2 id="finance-charts-heading">Grafieken</h2>
        <FinanceCategoryCharts
          expenses={overview.charts.expenses}
          income={overview.charts.income}
        />
      </section>
      <section
        aria-labelledby="finance-categories-heading"
        className={styles.section}
        data-finance-section
      >
        <h2 id="finance-categories-heading">Per categorie</h2>
        <FinanceCategoryTable categories={overview.categories} />
      </section>
      <section
        aria-labelledby="finance-open-heading"
        className={styles.section}
        data-finance-section
      >
        <h2 id="finance-open-heading">Openstaande betalingen</h2>
        <FinanceOpenPaymentsTable payments={overview.openPayments} />
      </section>
      <section
        aria-labelledby="finance-ledger-heading"
        className={styles.section}
        data-finance-section
      >
        <h2 id="finance-ledger-heading">Boekingen</h2>
        <FinanceLedgerTable
          adminRoute={adminRoute}
          visibleCollections={visibleCollections}
          bookingsUrl={bookingsUrl}
          canManageFinance={data.canManageFinance}
          entries={overview.ledger}
          seasons={seasons}
          showSeason={selectedSeasonId === null}
        />
      </section>
    </>
  );
}

export function FinanceOverviewView({
  result,
  template,
}: {
  result: FinanceOverviewResult;
  template: FinanceTemplateProps;
}) {
  if (result.status !== 'ok') {
    return <FinanceAccessDenied status={result.status} template={template} />;
  }

  const bookingsUrl = formatAdminURL({
    adminRoute: template.payload.config.routes.admin,
    path: '/collections/bookings',
  });
  const newBookingUrl = formatAdminURL({
    adminRoute: template.payload.config.routes.admin,
    path: '/collections/bookings/create',
  });

  return (
    <FinanceTemplate template={template}>
      <Gutter>
        <div className={styles.view} data-finance-view>
          <header className={styles.header} data-finance-header>
            <div>
              <p className={styles.eyebrow} data-finance-eyebrow>
                Interne administratie
              </p>
              <h1>Financiën</h1>
              <p className={styles.intro} data-finance-intro>
                Overzicht van ontvangsten, uitgaven en openstaande betalingen op
                basis van boekingen.
              </p>
            </div>
            {result.data.canManageFinance ? (
              <div className={styles.headerActions}>
                <Button
                  buttonStyle="primary"
                  el="link"
                  icon="plus"
                  margin={false}
                  to={newBookingUrl}
                >
                  Nieuwe boeking
                </Button>
                <Button
                  buttonStyle="secondary"
                  el="link"
                  margin={false}
                  to={bookingsUrl}
                >
                  Bekijk boekingen
                </Button>
              </div>
            ) : null}
          </header>
          <FinanceOverviewContent
            adminRoute={template.payload.config.routes.admin}
            visibleCollections={
              template.initPageResult.visibleEntities.collections
            }
            bookingsUrl={bookingsUrl}
            data={result.data}
          />
        </div>
      </Gutter>
    </FinanceTemplate>
  );
}

export async function FinanceView(props: AdminViewServerProps) {
  const result = await loadFinanceOverview({
    payload: props.payload,
    req: props.initPageResult.req,
    seasonParam: readSeasonParam(props.searchParams),
  });

  return <FinanceOverviewView result={result} template={props} />;
}
