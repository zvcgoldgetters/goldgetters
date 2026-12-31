import { getPayload } from 'payload';
import { lstatSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { basename, dirname } from 'node:path';
import {
  opponentFixtureName,
  opponentFixtureSlug,
  seasonFixtureName,
  shortOpponentFixtureName,
} from './statistics-fixture';

const SYNTHETIC_ALBUM_COUNT = 23;
const SYNTHETIC_NEWS_COUNT = 13;
const SYNTHETIC_SLUG_WIDTH = 2;
const SYNTHETIC_NEWS_YEAR = 2026;
const SYNTHETIC_NEWS_MONTH = 0;
const SYNTHETIC_NEWS_START_DAY = 13;

function assertFixtureDatabase(databaseUri: string | undefined): void {
  const refusal =
    'Statistics fixtures require the temporary Playwright database.';
  // A file URL parser alone accepts relative file: URLs and silently drops a query.
  if (
    !databaseUri?.startsWith('file:/') ||
    /[?#]/.test(databaseUri) ||
    process.env.DATABASE_AUTH_TOKEN
  ) {
    throw new Error(refusal);
  }

  const databasePath = fileURLToPath(databaseUri);
  // Validate the same path libSQL will open without relying on URL normalization.
  if (
    databaseUri !== `file:${databasePath}` &&
    databaseUri !== pathToFileURL(databasePath).href
  ) {
    throw new Error(refusal);
  }

  const directory = realpathSync(dirname(databasePath));
  const stats = lstatSync(databasePath, { throwIfNoEntry: false });
  if (
    dirname(directory) !== realpathSync(tmpdir()) ||
    !basename(directory).startsWith('goldgetters-e2e-') ||
    (stats && !stats.isFile())
  ) {
    throw new Error(refusal);
  }
}

assertFixtureDatabase(process.env.DATABASE_URI);

const { default: config } = await import('../payload.config');
const payload = await getPayload({ config });

try {
  // Playwright workers share this local database across browser projects.
  await payload.db.drizzle.run('PRAGMA journal_mode = WAL');
  const season = await payload.create({
    collection: 'seasons',
    data: { name: seasonFixtureName },
  });
  const club = await payload.create({
    collection: 'teams',
    data: { name: 'ZVC Goldgetters', slug: 'zvc-goldgetters' },
  });
  const opponent = await payload.create({
    collection: 'teams',
    data: { name: opponentFixtureName, slug: opponentFixtureSlug },
  });

  const shortOpponent = await payload.create({
    collection: 'teams',
    data: { name: shortOpponentFixtureName, slug: 'fixture-short-opponent' },
  });

  await payload.create({
    collection: 'matches',
    data: {
      title: 'Opponent at home',
      date: '2021-01-03T19:00:00.000Z',
      homeTeam: opponent.id,
      awayTeam: club.id,
      homeScore: 1,
      awayScore: 3,
      status: 'played',
      season: season.id,
    },
  });
  await payload.create({
    collection: 'matches',
    data: {
      title: 'Goldgetters at home',
      date: '2021-01-10T19:00:00.000Z',
      homeTeam: club.id,
      awayTeam: opponent.id,
      homeScore: 2,
      awayScore: 0,
      status: 'played',
      season: season.id,
    },
  });
  await payload.create({
    collection: 'matches',
    data: {
      title: 'Au Contraire at home',
      date: '2021-01-17T19:00:00.000Z',
      homeTeam: shortOpponent.id,
      awayTeam: club.id,
      homeScore: 0,
      awayScore: 0,
      status: 'played',
      season: season.id,
    },
  });
  await payload.create({
    collection: 'matches',
    data: {
      title: 'Au Contraire unscored fixture',
      date: '2021-01-24T19:00:00.000Z',
      homeTeam: shortOpponent.id,
      awayTeam: club.id,
      status: 'scheduled',
      season: season.id,
    },
  });
  await payload.create({
    collection: 'albums',
    data: {
      title: 'Winteralbum',
      eventDate: '2025-01-11',
      _status: 'published',
    },
  });
  await payload.create({
    collection: 'albums',
    data: {
      title: 'Herfstalbum',
      eventDate: '2025-10-11',
      _status: 'published',
    },
  });
  await Promise.all(
    Array.from({ length: SYNTHETIC_ALBUM_COUNT }, (_, index) =>
      payload.create({
        collection: 'albums',
        data: {
          title: `Paginatiealbum ${String(index + 1).padStart(SYNTHETIC_SLUG_WIDTH, '0')}`,
          eventDate: '2024-12-01',
          _status: 'published',
        },
      }),
    ),
  );
  const newsBody = {
    root: {
      type: 'root' as const,
      direction: 'ltr' as const,
      format: '' as const,
      indent: 0,
      version: 1,
      children: [
        {
          type: 'paragraph' as const,
          direction: 'ltr' as const,
          format: '' as const,
          indent: 0,
          version: 1,
          children: [
            {
              type: 'text' as const,
              detail: 0,
              format: 0,
              mode: 'normal' as const,
              style: '',
              text: 'Synthetisch nieuwsbericht voor route- en paginatietests.',
              version: 1,
            },
          ],
        },
      ],
    },
  };
  await Promise.all(
    Array.from({ length: SYNTHETIC_NEWS_COUNT }, (_, index) =>
      payload.create({
        collection: 'news',
        data: {
          _status: 'published',
          title: `Paginatiebericht ${String(index + 1).padStart(SYNTHETIC_SLUG_WIDTH, '0')}`,
          slug: `paginatiebericht-${String(index + 1).padStart(SYNTHETIC_SLUG_WIDTH, '0')}`,
          publishedAt: new Date(
            Date.UTC(
              SYNTHETIC_NEWS_YEAR,
              SYNTHETIC_NEWS_MONTH,
              SYNTHETIC_NEWS_START_DAY - index,
            ),
          ).toISOString(),
          body: newsBody,
        },
        overrideAccess: true,
      }),
    ),
  );
  await payload.create({
    collection: 'players',
    data: {
      name: 'Synthetic Keeper',
      status: 'reserve',
      position: 'goalkeeper',
      joinedAt: '2020-01-01',
    },
  });
  await payload.create({
    collection: 'players',
    data: {
      name: 'Synthetic Outfield',
      status: 'reserve',
      position: 'outfield',
      joinedAt: '2023-01-01',
    },
  });
  await payload.create({
    collection: 'players',
    data: {
      name: 'Synthetic Very Long Outfield Player',
      status: 'reserve',
      position: 'outfield',
      joinedAt: '2019-01-01',
    },
  });

  const legacyRedirectPlayer = await payload.create({
    collection: 'players',
    data: {
      name: 'Synthetic Legacy Redirect Player',
      status: 'historical',
      licenseStatus: 'player',
      birthDate: '2000-01-02',
    },
  });
  await payload.create({
    collection: 'source-records',
    data: {
      sourceId: '920000001',
      sourceType: 'drupal-user-player',
      targetCollection: 'players',
      targetId: String(legacyRedirectPlayer.id),
    },
  });
} finally {
  await payload.destroy();
}
