import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildConfig,
  type Config,
  type DatabaseAdapterObj,
  type SharpDependency,
} from 'payload';
import { nl } from 'payload/i18n/nl';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { Albums } from '../collections/Albums';
import { Bookings } from '../collections/Bookings';
import { ImportRuns } from '../collections/ImportRuns';
import { Leagues } from '../collections/Leagues';
import { Matches } from '../collections/Matches';
import { News } from '../collections/News';
import { Players } from '../collections/Players';
import { Previews } from '../collections/Previews';
import { Reports } from '../collections/Reports';
import { RoleGrants } from '../collections/RoleGrants';
import { Seasons } from '../collections/Seasons';
import { SourceRecords } from '../collections/SourceRecords';
import { TeamEvents } from '../collections/TeamEvents';
import { Teams } from '../collections/Teams';
import { Users } from '../collections/Users';
import { Venues } from '../collections/Venues';
import { Media } from '../collections/Media';
import { clubSettings } from '../globals/ClubSettings';
import {
  withDefaultDenyCollectionAccess,
  withDefaultDenyGlobalAccess,
} from '../access/roles';
import { createPayloadEmailAdapter } from '../emailAdapter';
import { resolveServerEnv } from '../../lib/env/server';
import {
  withDutchAdminLabels,
  withDutchGlobalLabels,
} from '../admin/dutchLabels';

const dirname = path.dirname(fileURLToPath(import.meta.url));

export type PayloadConfigRuntime = {
  db: DatabaseAdapterObj;
  env: NodeJS.ProcessEnv;
  sharp: SharpDependency;
  plugins?: Config['plugins'];
};

/** Shared application schema and policy; runtime adapters are selected by the caller. */
export function createPayloadConfig(runtime: PayloadConfigRuntime) {
  const serverEnv = resolveServerEnv(runtime.env);
  if (!serverEnv.payloadSecret) {
    throw new Error('PAYLOAD_SECRET must be set');
  }

  return buildConfig({
    sharp: runtime.sharp,
    i18n: {
      fallbackLanguage: 'nl',
      supportedLanguages: { nl },
    },
    admin: {
      user: 'users',
      components: {
        afterDashboard: [
          '/payload/components/FinanceDashboardLink#FinanceDashboardLink',
        ],
        afterNavLinks: ['/payload/components/FinanceNavLink#FinanceNavLink'],
        views: {
          finance: {
            // eslint-disable-next-line @typescript-eslint/naming-convention
            Component: '/payload/views/FinanceView#FinanceView',
            path: '/finance',
            exact: true,
          },
        },
      },
      autoLogin:
        runtime.env.NODE_ENV === 'development' &&
        serverEnv.payloadAutoLoginEnabled &&
        serverEnv.payloadAdminEmail &&
        serverEnv.payloadAdminPassword
          ? {
              email: serverEnv.payloadAdminEmail,
              password: serverEnv.payloadAdminPassword,
              prefillOnly: false,
            }
          : false,
      importMap: { baseDir: path.resolve(dirname, '../..') },
    },
    collections: [
      Users,
      RoleGrants,
      Players,
      Teams,
      Venues,
      Leagues,
      Seasons,
      Matches,
      TeamEvents,
      Reports,
      Previews,
      News,
      Albums,
      Media,
      Bookings,
      SourceRecords,
      ImportRuns,
    ]
      .map(withDutchAdminLabels)
      .map(withDefaultDenyCollectionAccess),
    globals: [clubSettings]
      .map(withDutchGlobalLabels)
      .map(withDefaultDenyGlobalAccess),
    editor: lexicalEditor(),
    email: createPayloadEmailAdapter({
      fromAddress: serverEnv.payloadEmailFrom,
      fromName: serverEnv.payloadEmailFromName,
      smtpHost: serverEnv.smtpHost,
      smtpPass: serverEnv.smtpPass,
      smtpPort: serverEnv.smtpPort,
      smtpUser: serverEnv.smtpUser,
    }),
    plugins: runtime.plugins ?? [],
    graphQL: { disable: true },
    csrf: serverEnv.payloadCsrfOrigins,
    secret: serverEnv.payloadSecret,
    serverURL: serverEnv.payloadExplicitServerUrl,
    typescript: { outputFile: path.resolve(dirname, '../../payload-types.ts') },
    db: runtime.db,
  });
}
