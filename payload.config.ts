import path from 'path';
import { fileURLToPath } from 'url';
import { buildConfig } from 'payload';
import { nl } from 'payload/i18n/nl';
import sharp from 'sharp';
import { sqliteAdapter } from '@payloadcms/db-sqlite';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { Albums } from './payload/collections/Albums';
import { Bookings } from './payload/collections/Bookings';
import { ImportRuns } from './payload/collections/ImportRuns';
import { Leagues } from './payload/collections/Leagues';
import { Matches } from './payload/collections/Matches';
import { Media } from './payload/collections/Media';
import { News } from './payload/collections/News';
import { Players } from './payload/collections/Players';
import { Previews } from './payload/collections/Previews';
import { Reports } from './payload/collections/Reports';
import { RoleGrants } from './payload/collections/RoleGrants';
import { Seasons } from './payload/collections/Seasons';
import { SourceRecords } from './payload/collections/SourceRecords';
import { TeamEvents } from './payload/collections/TeamEvents';
import { Teams } from './payload/collections/Teams';
import { Users } from './payload/collections/Users';
import { Venues } from './payload/collections/Venues';
import { clubSettings } from './payload/globals/ClubSettings';
import {
  withDefaultDenyCollectionAccess,
  withDefaultDenyGlobalAccess,
} from './payload/access/roles';
import { createPayloadEmailAdapter } from './payload/emailAdapter';
import { serverEnv } from './lib/env/server';
import { createMediaStorage } from './payload/s3Storage';
import {
  withDutchAdminLabels,
  withDutchGlobalLabels,
} from './payload/admin/dutchLabels';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

if (!serverEnv.payloadSecret) {
  throw new Error('PAYLOAD_SECRET must be set');
}

const mediaStorage = createMediaStorage();

export default buildConfig({
  sharp,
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
          ['Component']: '/payload/views/FinanceView#FinanceView',
          path: '/finance',
          exact: true,
        },
      },
    },
    autoLogin:
      process.env.NODE_ENV === 'development' &&
      serverEnv.payloadAutoLoginEnabled &&
      serverEnv.payloadAdminEmail &&
      serverEnv.payloadAdminPassword
        ? {
            email: serverEnv.payloadAdminEmail,
            password: serverEnv.payloadAdminPassword,
            prefillOnly: false,
          }
        : false,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [
    News,
    Reports,
    Previews,
    Albums,
    Players,
    Teams,
    Venues,
    Leagues,
    Seasons,
    Matches,
    TeamEvents,
    Media,
    Bookings,
    Users,
    RoleGrants,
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
  plugins: mediaStorage ? [mediaStorage] : [],
  graphQL: {
    disable: true,
  },
  csrf: serverEnv.payloadCsrfOrigins,
  secret: serverEnv.payloadSecret,
  serverURL: serverEnv.payloadExplicitServerUrl,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: sqliteAdapter({
    // Import operations need target and source mapping writes to commit together.
    transactionOptions:
      process.env.PAYLOAD_IMPORT_TRANSACTIONS === 'true' ? {} : false,
    client: {
      url: serverEnv.databaseUri,
      authToken: serverEnv.databaseAuthToken,
    },
  }),
});
