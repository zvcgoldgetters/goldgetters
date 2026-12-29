import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import nextConfig from '../../next.config';

const APPROVED_MAPPINGS = [
  ['/drupal', '/'],
  ['/drupal/rss.xml', '/rss.xml'],
  ['/drupal/nieuws', '/nieuws'],
  ['/drupal/fotos', '/fotos'],
  ['/drupal/contact', '/contact'],
  ['/drupal/contact/algemeen', '/contact'],
  ['/drupal/wedstrijden', '/wedstrijden'],
  ['/drupal/nieuwsarchief', '/nieuws'],
  ['/drupal/statistieken/tegenstanders', '/statistieken/all#tegenstanders'],
  ['/drupal/ploeg', '/team'],
  ['/drupal/calendar/ical/calendar.ics', '/wedstrijden/kalender.ics'],
  ['/drupal/calendar/month', '/wedstrijden'],
  ['/drupal/calendar/week', '/wedstrijden'],
  ['/drupal/calendar/day', '/wedstrijden'],
  ['/drupal/calendar/year', '/wedstrijden'],
  ['/drupal/r/ical/calendar.ics', '/wedstrijden/kalender.ics'],
  ['/drupal/ical/wedstrijden.ics', '/wedstrijden/kalender.ics'],
  ['/calendar/ical/calendar.ics', '/wedstrijden/kalender.ics'],
  ['/calendar/month', '/wedstrijden'],
  ['/calendar/week', '/wedstrijden'],
  ['/calendar/day', '/wedstrijden'],
  ['/calendar/year', '/wedstrijden'],
  ['/ical/wedstrijden.ics', '/wedstrijden/kalender.ics'],
  ['/nieuwsarchief', '/nieuws'],
  ['/ploeg', '/team'],
  ['/r/ical/calendar.ics', '/wedstrijden/kalender.ics'],
] as const;

it('matches generated legacy manifest paths to approved permanent redirects', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'goldgetters-url-manifest-'));
  try {
    const sql = join(directory, 'synthetic.sql.gz');
    const crawl = join(directory, 'synthetic-crawl.json');
    const output = join(directory, 'legacy-url-manifest.json');
    writeFileSync(sql, gzipSync(''));
    writeFileSync(
      crawl,
      JSON.stringify({
        urls: APPROVED_MAPPINGS.map(([path]) => ({ path })),
      }),
    );
    execFileSync('python3', [
      '-B',
      'scripts/migration/url_manifest.py',
      '--sql',
      sql,
      '--crawl',
      crawl,
      '--output',
      output,
    ]);

    const manifest: unknown = JSON.parse(readFileSync(output, 'utf8'));
    expect(manifest).toMatchObject({
      entries: APPROVED_MAPPINGS.map(([path]) => path)
        .toSorted()
        // eslint-disable-next-line @typescript-eslint/naming-convention -- Match the Python manifest JSON keys.
        .map((path) => ({ legacy_path: path, query_parameters: [] })),
    });

    const redirects = await nextConfig.redirects?.();
    APPROVED_MAPPINGS.forEach(([source, destination]) => {
      if (source === '/drupal') {
        expect(
          redirects?.filter((redirect) => redirect.source === source),
          source,
        ).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              destination,
              permanent: true,
              missing: [{ type: 'query', key: 'q' }],
            }),
            expect.objectContaining({
              destination: '/nieuws',
              permanent: true,
              has: [{ type: 'query', key: 'q', value: 'nieuwsarchief' }],
            }),
          ]),
        );
        return;
      }

      expect(
        redirects?.filter((redirect) => redirect.source === source),
        source,
      ).toEqual([expect.objectContaining({ destination, permanent: true })]);
    });
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
});
