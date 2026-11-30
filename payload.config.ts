import path from 'path';
import { fileURLToPath } from 'url';
import { buildConfig } from 'payload';
import { sqliteAdapter } from '@payloadcms/db-sqlite';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { Albums } from './payload/collections/Albums';
import { Bookings } from './payload/collections/Bookings';
import { Leagues } from './payload/collections/Leagues';
import { Matches } from './payload/collections/Matches';
import { Media } from './payload/collections/Media';
import { News } from './payload/collections/News';
import { Players } from './payload/collections/Players';
import { Previews } from './payload/collections/Previews';
import { Reports } from './payload/collections/Reports';
import { RoleGrants } from './payload/collections/RoleGrants';
import { RsvpEvents } from './payload/collections/RsvpEvents';
import { RsvpResponses } from './payload/collections/RsvpResponses';
import { Seasons } from './payload/collections/Seasons';
import { SourceRecords } from './payload/collections/SourceRecords';
import { Teams } from './payload/collections/Teams';
import { Users } from './payload/collections/Users';
import { withMatchTransactions } from './payload/rsvp/matchTransaction';
import { Venues } from './payload/collections/Venues';
import { clubSettings } from './payload/globals/ClubSettings';
import {
  withDefaultDenyCollectionAccess,
  withDefaultDenyGlobalAccess,
} from './payload/access/roles';
import { createPayloadEmailAdapter } from './payload/emailAdapter';
import { serverEnv } from './lib/env/server';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

if (!serverEnv.payloadSecret) {
  throw new Error('PAYLOAD_SECRET must be set');
}

export default buildConfig({
  admin: {
    user: 'users',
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
    Users,
    RoleGrants,
    Players,
    Teams,
    Venues,
    Leagues,
    Seasons,
    Matches,
    RsvpEvents,
    RsvpResponses,
    Reports,
    Previews,
    News,
    Albums,
    Media,
    Bookings,
    SourceRecords,
  ].map(withDefaultDenyCollectionAccess),
  globals: [clubSettings].map(withDefaultDenyGlobalAccess),
  editor: lexicalEditor(),
  email: createPayloadEmailAdapter({
    fromAddress: serverEnv.payloadEmailFrom,
    fromName: serverEnv.payloadEmailFromName,
    smtpHost: serverEnv.smtpHost,
    smtpPass: serverEnv.smtpPass,
    smtpPort: serverEnv.smtpPort,
    smtpUser: serverEnv.smtpUser,
  }),
  graphQL: {
    disable: true,
  },
  secret: serverEnv.payloadSecret,
  serverURL: serverEnv.payloadServerUrl,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: withMatchTransactions(
    sqliteAdapter({
      wal: serverEnv.databaseUri.startsWith('file:'),
      transactionOptions: {},
      client: {
        url: serverEnv.databaseUri,
        authToken: serverEnv.databaseAuthToken,
      },
    }),
  ),
});
